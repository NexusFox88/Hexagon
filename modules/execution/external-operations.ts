import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { z } from 'zod';
import { transaction } from '../storage/database.js';
import { ExecutionError } from './errors.js';
import { checkPayload, read, record } from './external-runs.js';

// IDs are opaque references. Business data, evidence and verification stay with the executor.
const ref = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/);
const uuid = z
  .string()
  .uuid()
  .toLowerCase()
  .refine((s) => /[1-9a-f]/.test(s));
const version = z.string().regex(/^[1-9][0-9]{0,18}$/);
const identity = z.object({ operation_id: ref, intent_ref: ref, generation: uuid }).strict();
const conditional = identity.extend({ version });
const input = z.discriminatedUnion('action', [
  identity.extend({ action: z.literal('request'), ttl_seconds: z.number().int().min(1).max(86400) }),
  identity.extend({ action: z.literal('claim'), version: version.optional() }),
  conditional.extend({ action: z.literal('decide'), allow: z.boolean() }),
  conditional.extend({
    action: z.literal('resolve'),
    outcome: z.enum(['applied', 'not_applied']),
    stop_id: uuid,
    receipt_id: uuid,
  }),
]);
const columns = 'run_id,operation_id,intent_ref,generation,version::text,state,expires_at,stop_id,receipt_id';
function conflict(code: string): never {
  throw new ExecutionError(code, 409);
}

export class Operations {
  constructor(private pool: pg.Pool) {}

  async list(tenant: string, id: string, query: unknown) {
    const { operation_id, after } = z
      .object({ operation_id: ref.optional(), after: ref.optional() })
      .strict()
      .parse(query);
    await read(this.pool, tenant, id);
    const { rows } = await this.pool.query(
      `SELECT ${columns} FROM external_operations WHERE tenant_id=$1 AND run_id=$2
       AND ($3::text IS NULL OR operation_id=$3) AND ($4::text IS NULL OR operation_id>$4)
       ORDER BY operation_id LIMIT 101`,
      [tenant, id, operation_id, after],
    );
    return { operations: rows.slice(0, 100), next_after: rows.length > 100 ? rows[99].operation_id : null };
  }

  // Receipt of a terminal child and consumption by the parent are distinct commits.
  async receive(tenant: string, id: string, body: unknown) {
    const { child_id } = z.object({ child_id: uuid }).strict().parse(body);
    const key = 'inbox_' + child_id;
    return transaction(this.pool, async (db) => {
      const parent = await read(db, tenant, id, true);
      const child = await read(db, tenant, child_id);
      if (!parent.workspace_ref || parent.workspace_ref !== child.workspace_ref || parent.id === child.id)
        conflict('child_binding_mismatch');
      if (!['completed', 'failed', 'cancelled'].includes(child.state)) conflict('child_not_terminal');
      const prior = await db.query(
        `SELECT ${columns} FROM external_operations WHERE tenant_id=$1 AND run_id=$2 AND operation_id=$3`,
        [tenant, id, key],
      );
      if (prior.rowCount) return { operation: prior.rows[0], received: false };
      if (parent.state !== 'running') conflict('run_not_running');
      if (
        (
          await db.query('SELECT 1 FROM runner_actions WHERE tenant_id=$1 AND run_id=$2 LIMIT 1', [
            tenant,
            id,
          ])
        ).rowCount
      )
        conflict('runner_owns_execution');
      const generation = randomUUID();
      const { event } = await record(db, tenant, id, parent.state, 'operation.received', null, {
        operation_id: key,
        intent_ref: child_id,
        generation,
        child_state: child.state,
        child_version: child.last_id,
      });
      const result = await db.query(
        `INSERT INTO external_operations(tenant_id,run_id,operation_id,intent_ref,generation,version,state)
         VALUES($1,$2,$3,$4,$5,$6,'approved') RETURNING ${columns}`,
        [tenant, id, key, child_id, generation, event.id],
      );
      return { operation: result.rows[0], received: true };
    }).catch((e) => {
      if (e.code === '23505') conflict('child_already_bound');
      throw e;
    });
  }

  async mutate(tenant: string, id: string, body: unknown, ownerDecision = false) {
    const m = input.parse(body);
    if ((m.action === 'decide') !== ownerDecision)
      throw new ExecutionError('operation_decision_forbidden', 403);
    checkPayload([m.intent_ref, m.operation_id]);
    return transaction(this.pool, async (db) => {
      // Serialize with cancel, terminal writes and device dispatch on the parent run.
      const run = await read(db, tenant, id, true);
      const binding = [tenant, id, m.operation_id];
      const prev = (
        await db.query(
          `SELECT ${columns},expires_at<=clock_timestamp() AS expired FROM external_operations
         WHERE tenant_id=$1 AND run_id=$2 AND operation_id=$3`,
          binding,
        )
      ).rows[0];
      if (m.operation_id.startsWith('inbox_') && (!prev || m.action === 'request' || m.action === 'decide'))
        conflict('reserved_delivery');
      if (prev && prev.intent_ref !== m.intent_ref) conflict('operation_intent_conflict');
      if (prev && prev.generation !== m.generation) conflict('operation_generation_conflict');
      if (
        m.action === 'resolve' &&
        prev?.state === m.outcome &&
        prev.stop_id === m.stop_id &&
        prev.receipt_id === m.receipt_id
      ) {
        const original = await db.query(
          `SELECT 1 FROM external_run_events WHERE tenant_id=$1 AND run_id=$2
           AND sequence::text=$3 AND type='operation.active'
           AND data->>'operation_id'=$4 AND data->>'generation'=$5`,
          [tenant, id, m.version, m.operation_id, m.generation],
        );
        if (!original.rowCount) conflict('operation_version_conflict');
        const { expired, ...operation } = prev;
        return { operation, granted: false };
      }
      if (run.state !== 'running' && !(run.state === 'cancelling' && m.action === 'resolve'))
        conflict('run_not_running');
      if (
        (
          await db.query('SELECT 1 FROM runner_actions WHERE tenant_id=$1 AND run_id=$2 LIMIT 1', [
            tenant,
            id,
          ])
        ).rowCount
      )
        conflict('runner_owns_execution');
      if (m.action !== 'request' && m.version !== undefined && prev?.version !== m.version)
        conflict('operation_version_conflict');
      let state: string;
      switch (m.action) {
        case 'request':
          if (prev) conflict('operation_exists');
          state = 'waiting';
          break;
        case 'decide':
          if (
            !(prev?.state === 'waiting' || (!m.allow && prev?.state === 'approved')) ||
            (m.allow && prev.expired)
          )
            conflict('approval_unavailable');
          state = m.allow ? 'approved' : 'denied';
          break;
        case 'claim':
          // A repeated claim never returns another start grant, even with the same identity.
          if (prev && (prev.state !== 'approved' || !m.version || prev.expired))
            conflict('operation_not_claimable');
          state = 'active';
          break;
        case 'resolve':
          if (prev?.state !== 'active') conflict('operation_not_active');
          if (m.stop_id === m.receipt_id) throw new ExecutionError('invalid_evidence', 400);
          state = m.outcome;
          break;
      }
      const stop = m.action === 'resolve' ? m.stop_id : null;
      const receipt = m.action === 'resolve' ? m.receipt_id : null;
      const { event } = await record(db, tenant, id, run.state, 'operation.' + state, null, {
        operation_id: m.operation_id,
        intent_ref: m.intent_ref,
        generation: m.generation,
        ...(receipt ? { receipt_id: receipt, stop_id: stop } : {}),
      });
      const result = await db.query(
        `INSERT INTO external_operations(tenant_id,run_id,operation_id,intent_ref,generation,version,state,expires_at,stop_id,receipt_id)
         VALUES($1,$2,$3,$4,$5,$6,$7,clock_timestamp()+$8::integer*interval '1 second',$9,$10)
         ON CONFLICT (tenant_id,run_id,operation_id) DO UPDATE SET
           version=EXCLUDED.version,state=EXCLUDED.state,stop_id=EXCLUDED.stop_id,receipt_id=EXCLUDED.receipt_id
         RETURNING ${columns}`,
        [
          ...binding,
          m.intent_ref,
          m.generation,
          event.id,
          state,
          m.action === 'request' ? m.ttl_seconds : null,
          stop,
          receipt,
        ],
      );
      return { operation: result.rows[0], granted: m.action === 'claim' };
    }).catch((e) => {
      if (e.code === '23505') conflict('operation_receipt_conflict');
      throw e;
    });
  }
}
