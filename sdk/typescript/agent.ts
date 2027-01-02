import { EffectMetrics, type EffectOptions, Operation, type OperationSnapshot } from './operation.js';
import { provision, draft, type Change, type DraftOptions } from './workspace.js';
import type { Hexagon } from './index.js';
import {
  openSQLiteTimeline,
  type ExternalFinishState,
  type ExternalRun,
  type FollowOptions,
} from './external.js';
import { randomUUID } from 'node:crypto';

export interface Projection {
  type: string;
  data?: Record<string, unknown>;
  source_id?: string;
}
export type CaptureOptions<T> = { phase?: string; mapper?: (event: T) => Projection | null | undefined };
const kinds = new Set([
  'started',
  'session',
  'tool_call',
  'tool_result',
  'done',
  'error',
  'progress',
  'result',
]);
export function project(event: unknown): Projection | null {
  const kind = (event as { type?: unknown } | null)?.type;
  return typeof kind === 'string' && kinds.has(kind) ? { type: 'agent.' + kind } : null;
}

export interface EffectEvidence {
  outcome: 'applied' | 'not_applied';
  receipt_id: string;
  stop_id: string;
}
export interface RecoveryCheckpoint {
  run_id: string;
  state: ExternalRun['state'];
  after: string;
  last_type: string;
  resolution: (EffectEvidence & { after: string }) | null;
}

export class AgentRun {
  readonly id: string;
  readonly workspace: string | null;
  constructor(
    private client: Hexagon,
    record: ExternalRun,
    private server: string,
  ) {
    this.id = record.id;
    this.workspace = record.workspace_ref;
  }
  readonly effectMetrics = new EffectMetrics();
  effect<T>(id: string, options: EffectOptions<T>) {
    return this.operation(id).effect(this.effectMetrics, options);
  }
  operation(id: string) { return new Operation(this.client, this.id, id); }
  receive(childId: string) {
    return this.client.request<{operation: OperationSnapshot; received: boolean}>(
      'POST', '/external-runs/' + encodeURIComponent(this.id) + '/deliveries', {child_id:childId},
    );
  }
  async claim(phase = 'main') {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(phase)) throw new Error('invalid_phase');
    const head = await this.client.externalRun(this.id);
    if (head.state !== 'running') throw new Error('agent_not_running');
    return this.client.appendExternalEvent(this.id, {
      source_id: 'agent/claim/' + phase,
      type: 'agent.claimed',
      expected_after: head.last_id,
      data: { phase, claim: randomUUID().replaceAll('-', '') },
    });
  }
  emit(key: string, type: string, data: Record<string, unknown> = {}) {
    return this.client.appendExternalEvent(this.id, { source_id: key, type, data });
  }
  async capture<T>(
    source: () => Iterable<T> | AsyncIterable<T>,
    { phase = 'main', mapper = project }: CaptureOptions<T> = {},
  ) {
    await this.claim(phase);
    let i = 0;
    for await (const event of source()) {
      const item = mapper(event);
      if (item) await this.emit(item.source_id ?? 'agent/' + phase + '/' + i, item.type, item.data);
      i++;
    }
    return this;
  }
  finish(state: ExternalFinishState = 'completed', data: Record<string, unknown> = {}) {
    return this.client.finishExternalRun(this.id, { source_id: 'agent/finish', state, data });
  }
  /** Inspect a fixed prefix even if a new event arrives between the two reads. */
  async recovery(): Promise<RecoveryCheckpoint> {
    const head = await this.client.externalRun(this.id);
    const after = head.last_id;
    const { events } = await this.client.externalEvents(this.id, String(BigInt(after) - 1n));
    const last = events[0];
    if (!last || last.id !== after) throw new Error('missing_checkpoint');
    let resolution: RecoveryCheckpoint['resolution'] = null;
    if (last.source_id === 'agent/reconcile' && last.type === 'run.failed' &&
        last.data.reason === 'worker_interrupted') {
      const { after, outcome, receipt_id, stop_id } = last.data;
      resolution = { after, outcome, receipt_id, stop_id } as RecoveryCheckpoint['resolution'];
    }
    return { run_id: this.id, state: head.state, after, last_type: last.type, resolution };
  }

  /** Only after the application verifies worker termination and the external effect. */
  async reconcile(checkpoint: RecoveryCheckpoint, evidence: EffectEvidence) {
    const { after, state } = checkpoint;
    if (checkpoint.run_id !== this.id || !['running', 'cancelling'].includes(state) ||
        typeof after !== 'string' || !/^[1-9][0-9]{0,18}$/.test(after)) {
      throw new Error('invalid_checkpoint');
    }
    const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const { outcome, stop_id, receipt_id } = evidence;
    if (![stop_id, receipt_id].every(id => typeof id === 'string' && uuid.test(id) && /[1-9a-f]/i.test(id)) ||
        stop_id.toLowerCase() === receipt_id.toLowerCase() || !['applied', 'not_applied'].includes(outcome)) {
      throw new Error('invalid_evidence');
    }
    return this.client.finishExternalRun(this.id, {
      source_id: 'agent/reconcile', state: 'failed', expected_after: after,
      data: { reason: 'worker_interrupted', after, outcome,
        stop_id: stop_id.toLowerCase(), receipt_id: receipt_id.toLowerCase() },
    });
  }

  /** Catch up to the head seen at the first read, independently of other readers. */
  async *replay(after = '0'): AsyncGenerator<import('./external.js').ExternalEvent> {
    if (typeof after !== 'string' || !/^(0|[1-9][0-9]{0,18})$/.test(after))
      throw new Error('invalid_cursor');
    const end = BigInt((await this.client.externalRun(this.id)).last_id);
    let cursor = BigInt(after);
    if (cursor > end) throw new Error('cursor_ahead');
    while (cursor < end) {
      const { events } = await this.client.externalEvents(this.id, String(cursor));
      if (!events.length) throw new Error('incomplete_history');
      for (const event of events) {
        if (event.id !== String(cursor + 1n)) throw new Error('incomplete_history');
        cursor++;
        yield event;
        if (cursor === end) return;
      }
    }
  }

  async *watch(path: string, options?: FollowOptions) {
    const store = await openSQLiteTimeline(path);
    try {
      yield* this.client.followExternalRun(this.id, store, options);
    } finally {
      store.close();
    }
  }
  async page(after = '0'): Promise<import('./mobile.js').MobilePage> {
    const { events } = await this.client.externalEvents(this.id, after);
    return { run: this.id, events: events.map(({ id, type }) => ({ id, type })) };
  }
  async review(options: Change) {
    if (!this.workspace) throw new Error('workspace_required');
    const { code } = await this.client.inviteRunner(this.workspace);
    const id = await provision(this.server, this.workspace, code, options);
    return this.proposeChanges(id);
  }
  async openPullRequest(options: DraftOptions) {
    if ((await this.client.externalRun(this.id)).state !== 'completed')
      throw new Error('completed_run_required');
    const action = (await this.client.runnerActions(this.id)).actions.at(-1);
    if (!action) throw new Error('approved_push_required');
    return draft(this.server, this.id, action, options);
  }
  proposeChanges(runnerId: string, task = 'review', actionId = 'review') {
    return this.client.dispatchAction(this.id, { runner_id: runnerId, task, action_id: actionId });
  }
}
