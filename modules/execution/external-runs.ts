import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { z } from 'zod';
import { transaction } from '../storage/database.js';
import { ExecutionError } from './errors.js';

const reference = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,191}$/);
const cursor = z
  .string()
  .regex(/^(0|[1-9]\d{0,18})$/)
  .refine((v) => v.length < 19 || v <= '9223372036854775807');
const start = z
  .object({ executor: reference, external_id: reference, workspace_ref: reference.optional() })
  .strict();
const listing = start.partial().extend({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).default(0),
});
const reserved = /^(?:stream|run|runner|operation)(?:\.|$)/i;
const sensitive = /(?:authorization|cookie|password|passwd|(?:api|private)key|secret|token|credentials?)$/i;
const invalidText = /[\u0000\uD800-\uDFFF]/u;
const secretText =
  /(?:\bBearer\s+\S+|-----BEGIN [A-Z ]*PRIVATE KEY-----|\bhx[ri]?_(?:app_)?[A-Za-z0-9_-]{20,})/i;

// Producers must send sanitized projections. Reject common accidental credential
// fields before storage, including nested data. Never include values in errors.
export function checkPayload(value: unknown, depth = 0) {
  if (depth > 16) throw new ExecutionError('event_data_too_deep', 400);
  if (typeof value === 'string') {
    if (invalidText.test(value) || secretText.test(value)) throw new ExecutionError('unsafe_event_data', 400);
  } else if (typeof value === 'number' && !Number.isFinite(value)) {
    throw new ExecutionError('unsafe_event_data', 400);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      if (sensitive.test(key.replace(/[-_\s]/g, '')) || invalidText.test(key) || secretText.test(key))
        throw new ExecutionError('unsafe_event_data', 400);
      checkPayload(child, depth + 1);
    }
  }
}
const payload = z.record(z.unknown()).superRefine((data) => {
  checkPayload(data);
  if (Buffer.byteLength(JSON.stringify(data)) > 65536) throw new ExecutionError('event_data_too_large', 413);
});
const message = z
  .object({
    source_id: reference,
    expected_after: cursor.optional(),
    data: payload,
    type: z
      .string()
      .regex(/^[a-zA-Z][a-zA-Z0-9_.-]{0,95}$/)
      .refine((t) => !reserved.test(t)),
  })
  .strict();
const finish = message.omit({ type: true }).extend({ state: z.enum(['completed', 'failed', 'cancelled']) });
// Reconciliation is a conditional terminal write. Only opaque receipt references
// belong in the timeline. The application owns the actual stop and effect proofs.
const evidenceId = z.string().uuid().refine((v) => /[1-9a-f]/.test(v) && v === v.toLowerCase());
const resolution = z.object({
  reason: z.literal('worker_interrupted'),
  outcome: z.enum(['applied', 'not_applied']),
  after: cursor,
  receipt_id: evidenceId,
  stop_id: evidenceId,
}).strict();
const projection =
  'id,executor,external_id,workspace_ref,state,last_sequence::text AS last_id,created_at,updated_at';
const eventColumns = 'sequence::text AS id,type,data,source_id,created_at';
type State = 'running' | 'cancelling' | 'completed' | 'failed' | 'cancelled';
type Row = {
  id: string;
  executor: string;
  external_id: string;
  workspace_ref: string | null;
  state: State;
  last_id: string;
};
type Event = { id: string; type: string; data: unknown; source_id: string | null; created_at: Date };
const terminal = (state: State) => state !== 'running' && state !== 'cancelling';

export async function read(db: pg.Pool | pg.PoolClient, tenant: string, id: string, lock = false) {
  const row = (
    await db.query<Row>(
      `SELECT ${projection} FROM external_runs WHERE tenant_id=$1 AND id=$2${lock ? ' FOR UPDATE' : ''}`,
      [tenant, id],
    )
  ).rows[0];
  if (!row) throw new ExecutionError('external_run_not_found', 404);
  return row;
}

// The caller holds the parent row lock until BOTH the state and event commit.
// Sequences are per run, gapless across rollbacks, and independent of source IDs.
export async function record(
  db: pg.PoolClient,
  tenant: string,
  id: string,
  state: State,
  type: string,
  source: string | null,
  data: unknown,
) {
  const run = (
    await db.query<Row>(
      `UPDATE external_runs SET state=$3, last_sequence=last_sequence+1, updated_at=clock_timestamp()
     WHERE tenant_id=$1 AND id=$2 RETURNING ${projection}`,
      [tenant, id, state],
    )
  ).rows[0]!;
  const event = (
    await db.query<Event>(
      `INSERT INTO external_run_events(tenant_id,run_id,sequence,type,source_id,data)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING ${eventColumns}`,
      [tenant, id, run.last_id, type, source, JSON.stringify(data)],
    )
  ).rows[0]!;
  return { run, event };
}

export async function createExternal(db: pg.PoolClient, tenant: string, input: unknown) {
  const { executor, external_id, workspace_ref = null } = start.parse(input);
  checkPayload([executor, external_id, workspace_ref]);
  const id = randomUUID();
  const inserted = await db.query(
    `INSERT INTO external_runs(tenant_id,id,executor,external_id,workspace_ref,state)
         VALUES ($1,$2,$3,$4,$5,'running') ON CONFLICT(tenant_id,executor,external_id) DO NOTHING`,
    [tenant, id, executor, external_id, workspace_ref],
  );
  if (inserted.rowCount) {
    const { run } = await record(db, tenant, id, 'running', 'run.started', null, {
      executor,
      external_id,
      workspace_ref,
    });
    return { created: true, run };
  }
  const run = (
    await db.query<Row>(
      `SELECT ${projection} FROM external_runs WHERE tenant_id=$1 AND executor=$2 AND external_id=$3`,
      [tenant, executor, external_id],
    )
  ).rows[0]!;
  if (run.workspace_ref !== workspace_ref) throw new ExecutionError('external_id_conflict', 409);
  return { created: false, run };
}

export class ExternalRuns {
  constructor(private pool: pg.Pool) {}

  async create(tenant: string, input: unknown) {
    return transaction(this.pool, (db) => createExternal(db, tenant, input));
  }

  get(tenant: string, id: string) {
    return read(this.pool, tenant, id);
  }

  async list(tenant: string, input: unknown) {
    const q = listing.parse(input);
    const { rows } = await this.pool.query<Row>(
      `SELECT ${projection} FROM external_runs WHERE tenant_id=$1
       AND ($2::text IS NULL OR executor=$2) AND ($3::text IS NULL OR external_id=$3)
       AND ($4::text IS NULL OR workspace_ref=$4) ORDER BY created_at DESC,id DESC LIMIT $5 OFFSET $6`,
      [tenant, q.executor, q.external_id, q.workspace_ref, q.limit + 1, q.offset],
    );
    return { runs: rows.slice(0, q.limit), next_offset: rows.length > q.limit ? q.offset + q.limit : null };
  }

  async events(tenant: string, id: string, after = '0', limit: 32 | 500 = 500) {
    const run = await this.get(tenant, id);
    if (BigInt(cursor.parse(after)) > BigInt(run.last_id)) throw new ExecutionError('cursor_ahead', 409);
    return (
      await this.pool.query<Event>(
        `SELECT ${eventColumns} FROM external_run_events
       WHERE tenant_id=$1 AND run_id=$2 AND sequence>$3 ORDER BY sequence LIMIT $4`,
        [tenant, id, after, limit],
      )
    ).rows;
  }

  async cancel(tenant: string, id: string) {
    return transaction(this.pool, async (db) => {
      const run = await read(db, tenant, id, true);
      if (run.state !== 'running') return run;
      const cancelling = await record(db, tenant, id, 'cancelling', 'run.cancelling', null, {});
      await db.query(
        "UPDATE external_operations SET state='denied',version=$3 WHERE tenant_id=$1 AND run_id=$2 AND state IN ('waiting','approved')",
        [tenant,id,cancelling.event.id],
      );
      // No execution was authorized yet. Invalidate any outstanding pre-start lease.
      const pending = await db.query(
        `UPDATE runner_actions SET state='cancelled', updated_at=clock_timestamp()
         WHERE tenant_id=$1 AND run_id=$2 AND state IN ('queued','leased','review') RETURNING action_id`,
        [tenant, id],
      );
      if (!pending.rowCount) {
        const latest = (
          await db.query(
            'SELECT state FROM runner_actions WHERE tenant_id=$1 AND run_id=$2 ORDER BY created_at DESC LIMIT 1',
            [tenant, id],
          )
        ).rows[0];
        if (!latest || ['running', 'uncertain'].includes(latest.state)) return cancelling.run;
        return (
          await record(db, tenant, id, 'cancelled', 'run.cancelled', null, { reason: 'no_running_action' })
        ).run;
      }
      return (
        await record(db, tenant, id, 'cancelled', 'run.cancelled', null, {
          action_id: pending.rows[0].action_id,
          reason: 'cancelled_before_start',
        })
      ).run;
    });
  }

  append(tenant: string, id: string, input: unknown) {
    const m = message.parse(input);
    return this.write(tenant, id, m, m.type);
  }

  finish(tenant: string, id: string, input: unknown) {
    const m = finish.parse(input);
    return this.write(tenant, id, m, `run.${m.state}`, m.state);
  }

  private write(
    tenant: string,
    id: string,
    m: Pick<z.infer<typeof message>, 'source_id' | 'expected_after' | 'data'>,
    type: string,
    final?: State,
  ) {
    checkPayload([m.source_id, type]);
    if (m.source_id === 'agent/reconcile') {
      const proof = resolution.parse(m.data);
      if (final !== 'failed' || proof.after === '0' || proof.after !== m.expected_after ||
          proof.stop_id === proof.receipt_id) {
        throw new ExecutionError('invalid_reconciliation', 400);
      }
    }
    return transaction(this.pool, async (db) => {
      const run = await read(db, tenant, id, true);
      // Lost acknowledgments can surface long after the run has finished.
      const prior = (
        await db.query<Event & { same: boolean }>(
          `SELECT ${eventColumns}, (type=$4 AND data=$5::jsonb) AS same FROM external_run_events
         WHERE tenant_id=$1 AND run_id=$2 AND source_id=$3`,
          [tenant, id, m.source_id, type, JSON.stringify(m.data)],
        )
      ).rows[0];
      if (prior) {
        const { same, ...event } = prior;
        if (!same) throw new ExecutionError('event_source_conflict', 409);
        return event;
      }
      if (terminal(run.state)) throw new ExecutionError('external_run_finished', 409);
      if (m.expected_after !== undefined && m.expected_after !== run.last_id)
        throw new ExecutionError('event_order_conflict', 409);
      if (final) {
        if ((await db.query(
          "SELECT 1 FROM external_operations WHERE tenant_id=$1 AND run_id=$2 AND state IN ('active','waiting','approved') LIMIT 1",
          [tenant,id],
        )).rowCount) throw new ExecutionError('operation_pending',409);
        const last = (
          await db.query(
            `SELECT state,delivery FROM runner_actions WHERE tenant_id=$1 AND run_id=$2
           ORDER BY created_at DESC,action_id DESC LIMIT 1`,
            [tenant, id],
          )
        ).rows[0];
        if (
          last &&
          (['queued', 'leased', 'review', 'running', 'uncertain'].includes(last.state) ||
            (final === 'completed' && (last.delivery || last.state !== 'succeeded')) ||
            final === 'cancelled')
        )
          throw new ExecutionError('runner_receipt_required', 409);
      }
      if (
        final === 'cancelled' &&
        (run.state !== 'cancelling' || !reference.safeParse(m.data.stop_receipt).success)
      )
        throw new ExecutionError('stop_confirmation_required', 409);
      return (await record(db, tenant, id, final ?? run.state, type, m.source_id, m.data)).event;
    });
  }
}
