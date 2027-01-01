import { randomUUID } from 'node:crypto';
import type { Hexagon } from './index.js';
import type { EffectEvidence } from './agent.js';

export interface OperationSnapshot {
  run_id: string;
  operation_id: string;
  intent_ref: string;
  generation: string;
  version: string;
  state: 'waiting' | 'approved' | 'denied' | 'active' | 'applied' | 'not_applied';
  expires_at: string | null;
  stop_id: string | null;
  receipt_id: string | null;
}
export type OperationReceipt<T> = Pick<
  OperationSnapshot,
  'run_id' | 'operation_id' | 'generation' | 'intent_ref'
> &
  EffectEvidence & { reply: T };

export type RecoveredReply<T> =
  | { outcome: 'unknown'; reads: number }
  | {
      outcome: EffectEvidence['outcome'];
      reads: number;
      reply: T;
      receipt_id: string;
    };

export interface RecoveryOptions {
  maxReads?: number;
  delayMs?: number;
}

export type EffectResult<T> = RecoveredReply<T> | { outcome: 'blocked'; reads: 0 };
type MaybePromise<T> = T | Promise<T>;
export interface EffectOptions<T> extends RecoveryOptions {
  intent: string;
  authorize: () => MaybePromise<boolean>;
  execute: (grant: Readonly<OperationSnapshot>) => unknown;
  lookup: (grant: Readonly<OperationSnapshot>) => MaybePromise<OperationReceipt<T> | null>;
}

/** Local to this handle. Export aggregate snapshots to your own metrics sink. */
export class EffectMetrics {
  private readonly confirmed = new Set<string>();
  private readonly counts = {
    execution_attempts: 0,
    blocked_attempts: 0,
    unauthorized_attempts: 0,
    recovered_receipts: 0,
    unknown_outcomes: 0,
    reconciliation_reads: 0,
  };
  recordUnauthorizedAttempt() {
    this.counts.unauthorized_attempts++;
  }
  snapshot() {
    return { ...this.counts, confirmed_effects: this.confirmed.size };
  }
  /** @internal */
  observe(key: keyof EffectMetrics['counts']) {
    this.counts[key]++;
  }
  /** @internal */
  confirm(id: string) {
    this.confirmed.add(id);
  }
}

type Result = { operation: OperationSnapshot; granted: boolean };

/** A handle is read-only until explicitly claimed. Never execute on a replay or an HTTP error. */
export class Operation {
  private path: string;
  constructor(
    private client: Hexagon,
    private run: string,
    private id: string,
  ) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(id)) throw new Error('invalid_operation_id');
    this.path = '/external-runs/' + encodeURIComponent(run) + '/operations';
  }

  async read(): Promise<OperationSnapshot | null> {
    const page = await this.client.request<{ operations: OperationSnapshot[] }>(
      'GET',
      this.path + '?operation_id=' + this.id,
    );
    return page.operations[0] ?? null;
  }

  private bind(snapshot: OperationSnapshot) {
    const { operation_id, run_id, generation, intent_ref, version } = snapshot;
    if (operation_id !== this.id || run_id !== this.run) throw new Error('operation_mismatch');
    return { operation_id, generation, intent_ref, version };
  }

  async request(intentRef: string, ttlSeconds = 300, generation = randomUUID() as string) {
    return (
      await this.client.request<Result>('POST', this.path, {
        operation_id: this.id,
        action: 'request',
        intent_ref: intentRef,
        ttl_seconds: ttlSeconds,
        generation,
      })
    ).operation;
  }

  async decide(snapshot: OperationSnapshot, allow: boolean) {
    return (
      await this.client.request<Result>('POST', this.path + '/decision', {
        ...this.bind(snapshot),
        action: 'decide',
        allow,
      })
    ).operation;
  }

  async claim(intent: string | OperationSnapshot, generation = randomUUID() as string) {
    const result = await this.client.request<Result>('POST', this.path, {
      ...(typeof intent === 'string'
        ? { operation_id: this.id, intent_ref: intent, generation }
        : this.bind(intent)),
      action: 'claim',
    });
    if (!result.granted || result.operation.state !== 'active') throw new Error('operation_not_granted');
    return result.operation;
  }

  /** Run a trusted host callback once. An interrupted dispatch remains active until reconciled. */
  async perform(
    intent: string,
    execute: (grant: OperationSnapshot) => Promise<EffectEvidence>,
    review?: { generation: string; ttlSeconds?: number },
  ) {
    if (review !== undefined && !review?.generation) throw new Error('missing_review_generation');
    const previous = await this.read();
    if (previous) {
      if (previous.intent_ref !== intent) throw new Error('operation_intent_conflict');
      if (review && previous.generation !== review.generation)
        throw new Error('operation_generation_conflict');
      if (!review || previous.state !== 'approved') return previous;
    } else if (review) {
      return this.request(intent, review.ttlSeconds ?? 300, review.generation);
    }
    const grant = await this.claim(previous ?? intent);
    return this.resolve(grant, await execute(grant));
  }

  /** Claim once, then consult the authoritative receipt on every invocation. */
  async effect<T>(metrics: EffectMetrics, options: EffectOptions<T>): Promise<EffectResult<T>> {
    const { intent, authorize, execute, lookup, maxReads = 1, delayMs = 250 } = options;
    validateBudget(maxReads, delayMs);
    if (typeof intent !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/.test(intent))
      throw new Error('invalid_intent_ref');
    if (
      [authorize, execute, lookup].some(
        (fn) =>
          typeof fn !== 'function' ||
          ['GeneratorFunction', 'AsyncGeneratorFunction'].includes(fn.constructor?.name),
      )
    )
      throw new TypeError('invalid_effect_callbacks');
    let snapshot = await this.read();
    let dispatched = false;
    if (!snapshot) {
      const allowed = await authorize();
      if (typeof allowed !== 'boolean') throw new TypeError('invalid_authorization');
      if (!allowed) {
        metrics.observe('blocked_attempts');
        return { outcome: 'blocked', reads: 0 };
      }
      try {
        snapshot = await this.claim(intent);
        dispatched = true;
      } catch (error) {
        const conflict = error as { status?: number; code?: string };
        if (conflict?.status !== 409 || conflict.code !== 'operation_generation_conflict') throw error;
        snapshot = await this.read();
        if (!snapshot) throw error;
      }
    }
    this.bind(snapshot);
    if (snapshot.intent_ref !== intent) throw new Error('operation_intent_conflict');
    if (!['active', 'applied', 'not_applied'].includes(snapshot.state)) {
      metrics.observe('blocked_attempts');
      return { outcome: 'blocked', reads: 0 };
    }
    try {
      if (dispatched) {
        metrics.observe('execution_attempts');
        await execute({ ...snapshot });
      }
      const result = await this.recoverSnapshot<T>(
        snapshot,
        (grant) => {
          metrics.observe('reconciliation_reads');
          return lookup(grant);
        },
        maxReads,
        delayMs,
      );
      if (result.outcome === 'unknown') metrics.observe('unknown_outcomes');
      else {
        if (result.outcome === 'applied') metrics.confirm(this.id);
        if (!dispatched) metrics.observe('recovered_receipts');
      }
      return result;
    } catch (error) {
      metrics.observe('unknown_outcomes');
      throw error;
    }
  }

  /** Only read the host's durable receipt. Never call the original tool here. */
  async recover<T>(
    intent: string,
    lookup: (
      operation: Readonly<OperationSnapshot>,
    ) => OperationReceipt<T> | null | Promise<OperationReceipt<T> | null>,
    { maxReads = 1, delayMs = 250 }: RecoveryOptions = {},
  ): Promise<RecoveredReply<T>> {
    validateBudget(maxReads, delayMs);
    const snapshot = await this.read();
    if (!snapshot) throw new Error('operation_missing');
    this.bind(snapshot);
    if (snapshot.intent_ref !== intent) throw new Error('operation_intent_conflict');
    return this.recoverSnapshot<T>(snapshot, lookup, maxReads, delayMs);
  }

  private async recoverSnapshot<T>(
    snapshot: OperationSnapshot,
    lookup: EffectOptions<T>['lookup'],
    maxReads: number,
    delayMs: number,
  ): Promise<RecoveredReply<T>> {
    const intent = snapshot.intent_ref;
    if (!['active', 'applied', 'not_applied'].includes(snapshot.state))
      throw new Error('operation_not_dispatched');

    for (let reads = 1; reads <= maxReads; reads++) {
      if (reads > 1 && delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
      const row = await lookup({ ...snapshot });
      if (row === null) continue;
      if (
        !row ||
        row.run_id !== snapshot.run_id ||
        row.operation_id !== this.id ||
        row.generation !== snapshot.generation ||
        row.intent_ref !== intent ||
        !['applied', 'not_applied'].includes(row.outcome) ||
        !Object.hasOwn(row, 'reply') ||
        row.reply === undefined
      )
        throw new Error('operation_receipt_mismatch');
      const { outcome, stop_id, receipt_id, reply } = row;
      if (![stop_id, receipt_id].every((id) => typeof id === 'string' && id === id.toLowerCase()))
        throw new Error('operation_receipt_mismatch');
      // Never serialize the business reply into the operation ledger or SSE.
      const settled =
        snapshot.state === 'active'
          ? await this.resolve(snapshot, { outcome, stop_id, receipt_id })
          : snapshot;
      if (
        settled.state !== outcome ||
        settled.stop_id !== stop_id ||
        settled.receipt_id !== receipt_id ||
        settled.generation !== snapshot.generation ||
        settled.run_id !== this.run ||
        settled.operation_id !== this.id ||
        settled.intent_ref !== intent
      )
        throw new Error('operation_receipt_mismatch');
      return { outcome, reply, receipt_id, reads };
    }
    return { outcome: 'unknown', reads: maxReads };
  }

  /** Supply the host's verified evidence, never infer an effect from a timeout. */
  async resolve(snapshot: OperationSnapshot, evidence: EffectEvidence) {
    const { outcome, receipt_id, stop_id } = evidence;
    return (
      await this.client.request<Result>('POST', this.path, {
        ...this.bind(snapshot),
        action: 'resolve',
        outcome,
        receipt_id,
        stop_id,
      })
    ).operation;
  }
}

function validateBudget(maxReads: number, delayMs: number) {
  if (
    !Number.isInteger(maxReads) ||
    maxReads < 1 ||
    maxReads > 100 ||
    !Number.isInteger(delayMs) ||
    delayMs < 0 ||
    delayMs > 60_000
  )
    throw new Error('invalid_recovery_budget');
}
