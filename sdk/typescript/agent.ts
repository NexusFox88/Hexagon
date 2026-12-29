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
function project(event: unknown): Projection | null {
  const kind = (event as { type?: unknown } | null)?.type;
  return typeof kind === 'string' && kinds.has(kind) ? { type: 'agent.' + kind } : null;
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
