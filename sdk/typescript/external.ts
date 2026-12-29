import type { RunEvent } from './index.js';

export type ExternalRunInput = { executor: string; external_id: string; workspace_ref?: string };
export type ExternalFinishState = 'completed' | 'failed' | 'cancelled';
export type ExternalRun = Omit<ExternalRunInput, 'workspace_ref'> & {
  id: string;
  workspace_ref: string | null;
  state: 'running' | 'cancelling' | ExternalFinishState;
  last_id: string;
  created_at: string;
  updated_at: string;
};
type Submission = { source_id: string; expected_after?: string; data: Record<string, unknown> };
export type ExternalEventInput = Submission & { type: string };
export type ExternalFinishInput = Submission & { state: ExternalFinishState };
export type TimelineEvent = { id: string; type: string; data: Record<string, unknown> };
export type ExternalEvent = TimelineEvent & { source_id: string | null; created_at: string };
export interface ExternalTimeline {
  /** Read this run's committed rows in ascending order. No separate cursor. */
  read(run: string): Iterable<TimelineEvent> | AsyncIterable<TimelineEvent>;
  /** Atomically insert a row keyed by (run,id) before resolving. One writer per view. */
  append(run: string, event: TimelineEvent): Promise<void> | void;
}
// The schema is shared with the Python SDK. Load SQLite only when requested
// so callers using a custom store can still run on Node 20.
export async function openSQLiteTimeline(path: string): Promise<ExternalTimeline & { close(): void }> {
  if (!path || path === ':memory:') throw new Error('A durable timeline requires a file');
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(path);
  try {
    db.exec(`CREATE TABLE IF NOT EXISTS external_timeline (
      run TEXT NOT NULL, seq INTEGER NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL,
      PRIMARY KEY(run,seq))`);
    const read = db.prepare(
      'SELECT CAST(seq AS TEXT) AS id,type,data FROM external_timeline WHERE run=? ORDER BY seq',
    );
    const append = db.prepare('INSERT INTO external_timeline VALUES(?,?,?,?)');
    return {
      *read(run: string) {
        for (const row of read.iterate(run)) {
          yield { id: row.id as string, type: row.type as string, data: JSON.parse(row.data as string) };
        }
      },
      append(run, event) {
        append.run(run, event.id, event.type, JSON.stringify(event.data));
      },
      close() {
        db.close();
      },
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
export type FollowOptions = { signal?: AbortSignal; maxRetries?: number };
export class StreamInterrupted extends Error {}

function validate(event: RunEvent, after: string): asserts event is TimelineEvent {
  if (
    event.id !== String(BigInt(after) + 1n) ||
    typeof event.type !== 'string' ||
    !event.type ||
    event.type === 'stream.end' ||
    !event.data ||
    typeof event.data !== 'object' ||
    Array.isArray(event.data)
  )
    throw new Error('Invalid external timeline. Rebuild from retained history.');
}
function pause(ms: number, signal?: AbortSignal) {
  signal?.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', abort, { once: true });
  });
}

/** Replay the committed view once per invocation. Retry only stream reads. */
export async function* follow(
  run: string,
  store: ExternalTimeline,
  authorize: () => Promise<ExternalRun>,
  open: (after: string) => AsyncGenerator<RunEvent>,
  retryable: (error: unknown) => boolean,
  { signal, maxRetries = 5 }: FollowOptions,
): AsyncGenerator<TimelineEvent> {
  if (!Number.isSafeInteger(maxRetries) || maxRetries < 0) throw new RangeError('Invalid maxRetries');
  let after = '0',
    failures = 0,
    lastType = '';
  signal?.throwIfAborted();
  async function backoff(error: unknown) {
    signal?.throwIfAborted();
    if (!retryable(error) || failures >= maxRetries) throw error;
    await pause(Math.min(250 * 2 ** failures++, 4000), signal);
  }
  // A cache may outlive the token that originally populated it.
  let head: ExternalRun | undefined;
  for await (const row of store.read(run)) {
    while (!head) {
      try {
        head = await authorize();
        failures = 0;
      } catch (error) {
        await backoff(error);
      }
    }
    if (head.id !== run || BigInt(row.id) > BigInt(head.last_id))
      throw new Error('Invalid external timeline. Rebuild from retained history.');
    signal?.throwIfAborted();
    validate(row, after);
    after = row.id;
    lastType = row.type;
    yield row;
  }
  for (;;) {
    signal?.throwIfAborted();
    const stream = open(after);
    try {
      for (;;) {
        let row: RunEvent;
        try {
          const item = await stream.next();
          if (item.done) throw new StreamInterrupted('Missing stream.end');
          row = item.value;
        } catch (error) {
          await backoff(error);
          break;
        }
        if (row.type === 'stream.end') {
          const state = (row.data as { state?: string })?.state;
          if (!state || !['completed', 'failed', 'cancelled'].includes(state) || lastType !== 'run.' + state)
            throw new Error('Missing external run terminal event');
          return;
        }
        validate(row, after);
        await store.append(run, row);
        after = row.id;
        lastType = row.type;
        failures = 0;
        yield row;
      }
    } finally {
      await stream.return(undefined);
    }
  }
}
