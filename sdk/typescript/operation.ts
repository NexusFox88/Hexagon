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
