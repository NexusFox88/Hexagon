import { createHash, randomUUID } from 'node:crypto';
import { openSync, closeSync, constants } from 'node:fs';
import { createRequire } from 'node:module';
// Keep Node 20 clients using only the network API independent of node:sqlite types.
interface DatabaseSync {
  readonly isTransaction: boolean;
  close(): void;
  exec(sql: string): void;
  prepare(sql: string): {
    get(...args: (string | number)[]): Record<string, unknown> | undefined;
    all(...args: (string | number)[]): Record<string, unknown>[];
    run(...args: (string | number)[]): { changes: number | bigint };
  };
}
import type { Hexagon } from './index.js';
import type { ExternalFinishState } from './external.js';
import { project } from './agent.js';

const EVENTS = `CREATE TABLE IF NOT EXISTS hx_events_v1 (
 stream TEXT NOT NULL, seq INTEGER NOT NULL, source TEXT NOT NULL, kind TEXT NOT NULL,
 PRIMARY KEY(stream,seq), UNIQUE(stream,source))`;
const EFFECTS = `CREATE TABLE IF NOT EXISTS hx_effects_v1 (
 scope TEXT NOT NULL, name TEXT NOT NULL, intent TEXT NOT NULL,
 generation TEXT NOT NULL, receipt TEXT, PRIMARY KEY(scope,name))`;
const READ = 'SELECT intent,generation,receipt FROM hx_effects_v1 WHERE scope=? AND name=?';
const CLAIM =
  'INSERT INTO hx_effects_v1(scope,name,intent,generation) VALUES(?,?,?,?) ON CONFLICT(scope,name) DO NOTHING';
const SAVE =
  'UPDATE hx_effects_v1 SET receipt=? WHERE scope=? AND name=? AND generation=? AND receipt IS NULL';
type Sqlite = string | DatabaseSync;
type PgPool = {
  query(sql: string, values: string[]): Promise<{ rows: unknown[]; rowCount: number | null }>;
};
type State = { intent: string; generation: string; receipt: string | null };
type Maybe<T> = T | Promise<T>;
export type LocalGrant = { scope: string; key: string; intent: string; generation: string };
export type LocalEvidence = LocalGrant & { receipt_id: string; reply: string };
type Result =
  | { outcome: 'unknown' | 'blocked' }
  | { outcome: 'applied'; receipt_id: string; reply: string };

function id(value: string) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,191}$/.test(value))
    throw Error('invalid_local_reference');
  return value;
}
function open(path: Sqlite) {
  if (typeof path !== 'string') {
    if (path.isTransaction !== false) throw Error('active_host_transaction');
    return path;
  }
  if (!path || path.startsWith('file:')) throw Error('invalid_database_path');
  if (path !== ':memory:')
    closeSync(openSync(path, constants.O_CREAT | constants.O_RDWR | (constants.O_NOFOLLOW || 0), 0o600));
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout=5000');
  return db;
}
function transaction<T>(db: DatabaseSync, fn: () => T) {
  if (db.isTransaction !== false) throw Error('active_host_transaction');
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}
export class EffectStore {
  private closed = false;
  private constructor(
    private scope: string,
    private db?: DatabaseSync,
    private owned = false,
    private pool?: PgPool,
  ) {}
  static sqlite(path: Sqlite, scope = 'default') {
    id(scope);
    const db = open(path);
    db.exec(EFFECTS);
    return new EffectStore(scope, db, typeof path === 'string');
  }
  static async fromPostgres(pool: PgPool, scope = 'default') {
    id(scope);
    if (
      typeof (pool as { connect?: unknown }).connect !== 'function' ||
      'release' in pool ||
      'connection' in pool
    )
      throw Error('expected_pg_pool');
    await pool.query(EFFECTS, []);
    return new EffectStore(scope, undefined, false, pool);
  }
  close() {
    if (!this.closed && this.owned) this.db!.close();
    this.closed = true;
  }
  private async query(sql: string, args: string[]) {
    if (this.closed) throw Error('store_closed');
    if (this.pool) {
      let index = 0;
      const result = await this.pool.query(
        sql.replace(/\?/g, () => '$' + ++index),
        args,
      );
      return { row: result.rows[0] as State | undefined, changes: result.rowCount };
    }
    const db = this.db!;
    return transaction(db, () => {
      const stmt = db.prepare(sql);
      if (sql === READ) return { row: stmt.get(...args) as State | undefined, changes: 0 };
      return { row: undefined, changes: Number(stmt.run(...args).changes) };
    });
  }
  async execute(
    key: string,
    options: {
      intent: string;
      authorize?: () => Maybe<boolean>;
      execute: (grant: LocalGrant) => Maybe<unknown>;
      lookup: (grant: LocalGrant) => Maybe<LocalEvidence | null | undefined>;
    },
  ): Promise<Result> {
    const { intent, execute, lookup, authorize = () => true } = options;
    const args = [this.scope, id(key)];
    id(intent);
    if (
      [execute, lookup, authorize].some(
        (f) => typeof f !== 'function' || f.constructor.name.includes('Generator'),
      )
    )
      throw Error('invalid_callback');
    let { row } = await this.query(READ, args);
    let won = false;
    if (!row) {
      if ((await authorize()) !== true) return { outcome: 'blocked' };
      won = (await this.query(CLAIM, [...args, intent, randomUUID()])).changes === 1;
      row = (await this.query(READ, args)).row;
    }
    if (!row || row.intent !== intent) throw Error('operation_intent_conflict');
    const grant = { scope: this.scope, key, intent, generation: row.generation };
    if (won) await execute({ ...grant });
    if (row.receipt === null) {
      const ev = await lookup({ ...grant });
      if (ev == null) return { outcome: 'unknown' };
      if (Object.entries(grant).some(([k, v]) => ev[k as keyof LocalGrant] !== v))
        throw Error('operation_receipt_mismatch');
      if (
        typeof ev.reply !== 'string' ||
        Buffer.byteLength(ev.reply) > 65536 ||
        /[\uD800-\uDFFF]/u.test(ev.reply)
      )
        throw Error('invalid_effect_reply');
      const receipt = { outcome: 'applied', receipt_id: id(ev.receipt_id), reply: ev.reply };
      await this.query(SAVE, [JSON.stringify(receipt), ...args, row.generation]);
      const saved = (await this.query(READ, args)).row;
      const value = saved?.receipt && JSON.parse(saved.receipt);
      if (
        !value ||
        value.receipt_id !== receipt.receipt_id ||
        value.reply !== receipt.reply ||
        value.outcome !== 'applied'
      )
        throw Error('conflicting_receipt');
      return value;
    }
    return JSON.parse(row.receipt);
  }
}
function kind(value: string) {
  if (
    typeof value !== 'string' ||
    !/^[a-zA-Z][a-zA-Z0-9_.-]{0,95}$/.test(value) ||
    /^(stream|run|runner|operation)(\.|$)/i.test(value)
  )
    throw Error('invalid_event_type');
  return value;
}
type Snapshot = {
  schema: 'hexagon.timeline.v1';
  stream: string;
  events: { id: string; source_id: string; type: string }[];
};
export class Embedded {
  readonly effects: EffectStore;
  private db: DatabaseSync;
  private owned: boolean;
  private closed = false;
  constructor(
    path: Sqlite,
    private scope = 'default',
  ) {
    id(scope);
    this.db = open(path);
    this.owned = typeof path === 'string';
    this.db.exec(EVENTS);
    this.db.exec(
      'CREATE TABLE IF NOT EXISTS hx_sync_v1 (stream TEXT PRIMARY KEY, target TEXT NOT NULL)',
    );
    this.effects = EffectStore.sqlite(this.db, scope);
  }
  close() {
    this.effects.close();
    if (this.owned && !this.closed) this.db.close();
    this.closed = true;
  }
  track(executor: string, jobId: string) {
    if (this.closed) throw Error('store_closed');
    const stream = createHash('sha256')
      .update(JSON.stringify([this.scope, id(executor), id(jobId)]))
      .digest('hex');
    return new Timeline(() => {
      if (this.closed) throw Error('store_closed');
      return this.db;
    }, stream);
  }
  restore(executor: string, jobId: string, snapshot: Snapshot) {
    const job = this.track(executor, jobId);
    if (snapshot.schema !== 'hexagon.timeline.v1' || snapshot.stream !== job.id)
      throw Error('snapshot_mismatch');
    const events = snapshot.events;
    if (!['run.completed', 'run.failed', 'run.cancelled'].includes(events.at(-1)?.type ?? ''))
      throw Error('open_snapshot');
    transaction(this.db, () => {
      events.forEach((row, i) => {
        if (row.id !== String(i + 1) || (i === events.length - 1) !== (row.source_id === 'finish'))
          throw Error('invalid_snapshot');
        if (i < events.length - 1) kind(row.type);
        this.db
          .prepare('INSERT INTO hx_events_v1 VALUES(?,?,?,?)')
          .run(job.id, i + 1, id(row.source_id), row.type);
      });
    });
    return job;
  }
}
export class Timeline {
  constructor(
    private connection: () => DatabaseSync,
    readonly id: string,
  ) {}
  private append(source: string, type: string, exclusive = false) {
    id(source);
    const db = this.connection();
    return transaction(db, () => {
      const prior = db
        .prepare('SELECT seq,kind FROM hx_events_v1 WHERE stream=? AND source=?')
        .get(this.id, source);
      if (prior) {
        if (exclusive || prior.kind !== type) throw Error('source_conflict');
        return String(prior.seq);
      }
      const last = db
        .prepare('SELECT seq,source FROM hx_events_v1 WHERE stream=? ORDER BY seq DESC LIMIT 1')
        .get(this.id);
      if (last?.source === 'finish') throw Error('job_finished');
      const seq = Number(last?.seq ?? 0) + 1;
      db.prepare('INSERT INTO hx_events_v1 VALUES(?,?,?,?)').run(this.id, seq, source, type);
      return String(seq);
    });
  }
  emit(source: string, type: string) {
    return this.append('event/' + id(source), kind(type));
  }
  record(event: unknown) {
    const item = project(event);
    if (item) this.emit(randomUUID(), item.type);
  }
  async capture<T>(
    source: () => AsyncIterable<T> | Iterable<T>,
    {
      phase = 'main',
      mapper = project,
    }: {
      phase?: string;
      mapper?: (e: T) => { source_id?: string; type: string } | null | undefined;
    } = {},
  ) {
    this.append('claim/' + id(phase), 'agent.claimed', true);
    for await (const event of source()) {
      const item = mapper(event);
      if (item) this.emit(item.source_id ?? randomUUID(), item.type);
    }
    return this;
  }
  finish(state: ExternalFinishState = 'completed') {
    if (!['completed', 'failed', 'cancelled'].includes(state)) throw Error('invalid_terminal_state');
    return this.append('finish', 'run.' + state);
  }
  replay(after = '0'): Snapshot['events'] {
    if (typeof after !== 'string' || !/^(0|[1-9][0-9]{0,17})$/.test(after))
      throw Error('invalid_cursor');
    const db = this.connection();
    if (
      after !== '0' &&
      !db.prepare('SELECT 1 FROM hx_events_v1 WHERE stream=? AND seq=?').get(this.id, after)
    )
      throw Error('cursor_ahead');
    return db
      .prepare('SELECT seq,source,kind FROM hx_events_v1 WHERE stream=? AND seq>? ORDER BY seq')
      .all(this.id, after)
      .map((r) => ({ id: String(r.seq), source_id: String(r.source), type: String(r.kind) }));
  }
  export(): Snapshot {
    return { schema: 'hexagon.timeline.v1', stream: this.id, events: this.replay() };
  }
  async sync(client: Hexagon) {
    const remote = await client.track('embedded', this.id);
    const db = this.connection();
    transaction(db, () => {
      db.prepare('INSERT OR IGNORE INTO hx_sync_v1 VALUES (?,?)').run(this.id, remote.id);
      if (db.prepare('SELECT target FROM hx_sync_v1 WHERE stream=?').get(this.id)?.target !== remote.id)
        throw Error('sync_target_mismatch');
    });
    for (const row of this.replay()) {
      const input = { source_id: 'local/' + row.id, expected_after: row.id, data: {} };
      if (row.source_id === 'finish')
        await client.finishExternalRun(remote.id, {
          ...input,
          state: row.type.slice(4) as ExternalFinishState,
        });
      else await client.appendExternalEvent(remote.id, { ...input, type: row.type });
    }
    return remote.id;
  }
  importOtlp(trace: {
    resourceSpans: { scopeSpans: { spans: { traceId: string; spanId: string }[] }[] }[];
  }) {
    for (const resource of trace.resourceSpans)
      for (const scope of resource.scopeSpans)
        for (const span of scope.spans) {
          if (
            ![span.traceId, span.spanId].every(
              (x, i) =>
                typeof x === 'string' &&
                x.length === (i === 0 ? 32 : 16) &&
                /^[a-f0-9]+$/i.test(x) &&
                !/^0+$/.test(x),
            )
          )
            throw Error('invalid_span');
          this.emit('otel/' + span.traceId.toLowerCase() + '/' + span.spanId.toLowerCase(), 'otel.span');
        }
  }
}
