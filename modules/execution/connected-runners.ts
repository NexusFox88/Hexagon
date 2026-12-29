import { randomBytes, randomUUID } from 'node:crypto';
import type pg from 'pg';
import { z } from 'zod';
import { transaction } from '../storage/database.js';
import { tokenDigest } from '../credentials/api-auth.js';
import { ExecutionError } from './errors.js';
import { checkPayload, read, record } from './external-runs.js';

const label = z
  .string()
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,95}$/)
  .refine((v) => !v.includes('..'));
const ref = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:/@-]{0,191}$/);
const uuid = z.string().uuid();
const digest = z.string().regex(/^[0-9a-f]{64}$/);
const task = z.object({ id: label, profile: digest, mode: z.enum(['fixed', 'git']) }).strict();
const catalog = z
  .array(task)
  .min(1)
  .max(32)
  .refine((tasks) => new Set(tasks.map((t) => t.id)).size === tasks.length);
const registration = z
  .object({
    protocol: z.literal(1),
    workspace_ref: ref,
    platform: z.enum(['linux', 'windows', 'darwin']),
    tasks: catalog,
  })
  .strict();
const target = z.object({ run_id: uuid, action_id: label }).strict();
const held = target.extend({ lease_id: uuid });
const proposal = z
  .object({ base: z.string().regex(/^[a-f0-9]{40,64}$/), patch: digest, revision: digest })
  .strict();
const result = z
  .object({
    state: z.enum(['succeeded', 'failed', 'cancelled']),
    exit_code: z.number().int().nullable(),
    duration_ms: z.number().int().min(0).max(86400000),
    output_sha256: digest,
    stopped: z.boolean(),
    reason: z.enum(['exit', 'cancel', 'timeout', 'disconnected', 'policy']),
  })
  .strict()
  .refine(
    (r) =>
      r.stopped &&
      (r.state === 'cancelled'
        ? r.reason === 'cancel'
        : r.reason !== 'cancel' && (r.state === 'succeeded') === (r.exit_code === 0 && r.reason === 'exit')),
  );
const active = "state IN ('queued','leased','review','running','uncertain')";
const deviceFields = `id,workspace_ref,platform,tasks,last_seen,expires_at,revoked_at,
  CASE WHEN revoked_at IS NOT NULL THEN 'revoked' WHEN expires_at<=now() THEN 'expired'
       WHEN last_seen>now()-interval '15 seconds' THEN 'online' ELSE 'offline' END AS status`;
const fields =
  'run_id,action_id,runner_id,task,profile,mode,state,proposal,approval,receipt,created_at,updated_at';
const internal = fields + ',lease_id,lease_until>clock_timestamp() AS fresh';
type Action = z.infer<typeof target> & {
  task: string;
  runner_id: string;
  state: string;
  profile: string;
  mode: string;
  proposal: z.infer<typeof proposal> | null;
  approval: string | null;
  lease_id: string | null;
  fresh: boolean;
};
type Db = pg.PoolClient;

function fail(code: string, status = 409): never {
  throw new ExecutionError(code, status);
}
function expectToken(header: string | undefined, prefix: string) {
  if (!header?.startsWith('Bearer ' + prefix)) fail('runner_unauthorized', 401);
  return tokenDigest(header.slice(7));
}
async function action(db: Db, tenant: string, key: z.infer<typeof target>) {
  const a = (
    await db.query<Action>(
      `SELECT ${internal} FROM runner_actions
    WHERE tenant_id=$1 AND run_id=$2 AND action_id=$3 FOR UPDATE`,
      [tenant, key.run_id, key.action_id],
    )
  ).rows[0];
  if (!a) fail('runner_action_not_found', 404);
  return a;
}

// All writes lock the device (when necessary), then the run, then the action.
// Only the control plane can emit runner.* lifecycle events.
async function transition(
  db: Db,
  tenant: string,
  a: Action,
  state: string,
  detail: Record<string, unknown> = {},
) {
  const updated = await db.query(
    `UPDATE runner_actions SET state=$4,updated_at=clock_timestamp()
    WHERE tenant_id=$1 AND run_id=$2 AND action_id=$3 RETURNING ${fields}`,
    [tenant, a.run_id, a.action_id, state],
  );
  const run = await read(db, tenant, a.run_id);
  await record(db, tenant, a.run_id, run.state, 'runner.' + state, null, {
    runner_id: a.runner_id,
    action_id: a.action_id,
    task: a.task,
    ...detail,
  });
  return updated.rows[0];
}

export class ConnectedRunners {
  constructor(private pool: pg.Pool) {}

  async invite(tenant: string, input: unknown) {
    const { workspace_ref } = z.object({ workspace_ref: ref }).strict().parse(input);
    checkPayload(workspace_ref);
    const code = 'hxi_' + randomBytes(24).toString('base64url');
    const { rows } = await this.pool.query(
      `INSERT INTO runner_invitations(digest,tenant_id,workspace_ref,expires_at)
      VALUES($1,$2,$3,now()+interval '5 minutes') RETURNING expires_at`,
      [tokenDigest(code), tenant, workspace_ref],
    );
    return { code, expires_at: rows[0].expires_at };
  }

  async pair(header: string | undefined, input: unknown) {
    const hash = expectToken(header, 'hxi_');
    const config = registration.parse(input);
    checkPayload(config.tasks.map((t) => t.id));
    return transaction(this.pool, async (db) => {
      const invite = (
        await db.query(
          `UPDATE runner_invitations SET used_at=clock_timestamp()
        WHERE digest=$1 AND workspace_ref=$2 AND used_at IS NULL AND expires_at>clock_timestamp() RETURNING tenant_id`,
          [hash, config.workspace_ref],
        )
      ).rows[0];
      if (!invite) fail('invitation_unavailable', 401);
      const token = 'hxr_' + randomBytes(32).toString('base64url'),
        id = randomUUID();
      await db.query(
        `INSERT INTO connected_runners(tenant_id,id,token_digest,workspace_ref,platform,tasks)
        VALUES($1,$2,$3,$4,$5,$6)`,
        [
          invite.tenant_id,
          id,
          tokenDigest(token),
          config.workspace_ref,
          config.platform,
          JSON.stringify(config.tasks),
        ],
      );
      return { id, token, protocol: 1 };
    });
  }

  async list(tenant: string) {
    const { rows } = await this.pool.query(
      `SELECT ${deviceFields} FROM connected_runners WHERE tenant_id=$1 ORDER BY last_seen DESC`,
      [tenant],
    );
    return { runners: rows };
  }

  async revoke(tenant: string, id: string) {
    return transaction(this.pool, async (db) => {
      const device = (
        await db.query(
          `UPDATE connected_runners SET revoked_at=COALESCE(revoked_at,now())
        WHERE tenant_id=$1 AND id=$2 RETURNING ${deviceFields}`,
          [tenant, uuid.parse(id)],
        )
      ).rows[0];
      if (!device) fail('runner_not_found', 404);
      const pending = (
        await db.query(
          `SELECT run_id,action_id FROM runner_actions WHERE tenant_id=$1 AND runner_id=$2 AND ${active}`,
          [tenant, id],
        )
      ).rows[0];
      if (pending) {
        await read(db, tenant, pending.run_id, true);
        const a = await action(db, tenant, pending);
        if (['queued', 'review', 'leased'].includes(a.state))
          await transition(db, tenant, a, 'rejected', { reason: 'revoked' });
        if (a.state === 'running') await transition(db, tenant, a, 'uncertain', { reason: 'revoked' });
      }
      return device;
    });
  }

  async dispatch(tenant: string, runId: string, input: unknown) {
    const m = z.object({ runner_id: uuid, action_id: label, task: label }).strict().parse(input);
    checkPayload([m.task, m.action_id]);
    return transaction(this.pool, async (db) => {
      const device = (
        await db.query(
          `SELECT ${deviceFields} FROM connected_runners
        WHERE tenant_id=$1 AND id=$2 FOR UPDATE`,
          [tenant, m.runner_id],
        )
      ).rows[0];
      if (!device) fail('runner_not_found', 404);
      const run = await read(db, tenant, uuid.parse(runId), true);
      const prior = (
        await db.query(
          `SELECT ${fields} FROM runner_actions WHERE tenant_id=$1 AND run_id=$2 AND action_id=$3`,
          [tenant, runId, m.action_id],
        )
      ).rows[0];
      if (prior) {
        if (prior.runner_id !== m.runner_id || prior.task !== m.task) fail('action_id_conflict');
        return prior;
      }
      if (run.state !== 'running') fail('run_not_running');
      if (device.workspace_ref !== run.workspace_ref) fail('workspace_not_granted', 403);
      if (['expired', 'revoked'].includes(device.status)) fail('runner_unavailable');
      const profile = catalog.parse(device.tasks).find((t) => t.id === m.task);
      if (!profile) fail('task_not_granted', 403);
      const row = (
        await db.query<Action>(
          `INSERT INTO runner_actions(tenant_id,run_id,action_id,runner_id,task,profile,mode,state)
        VALUES($1,$2,$3,$4,$5,$6,$7,'queued') ON CONFLICT DO NOTHING RETURNING ${internal}`,
          [tenant, runId, m.action_id, m.runner_id, m.task, profile.profile, profile.mode],
        )
      ).rows[0];
      if (!row) fail('runner_or_run_busy');
      return transition(db, tenant, row, 'queued');
    });
  }

  async history(tenant: string, id: string) {
    await read(this.pool, tenant, uuid.parse(id));
    const { rows } = await this.pool.query(
      `SELECT ${fields} FROM runner_actions WHERE tenant_id=$1 AND run_id=$2 ORDER BY created_at`,
      [tenant, id],
    );
    return { actions: rows };
  }

  async decide(tenant: string, key: unknown, input: unknown, principal: string) {
    const targetId = target.parse(key);
    const decision = z
      .discriminatedUnion('decision', [
        z.object({ decision: z.enum(['approve', 'reject']), revision: digest }).strict(),
        z
          .object({ decision: z.literal('abandon'), verified_stopped: z.literal(true), evidence: label })
          .strict(),
      ])
      .parse(input);
    return transaction(this.pool, async (db) => {
      const run = await read(db, tenant, targetId.run_id, true);
      const a = await action(db, tenant, targetId);
      if (decision.decision === 'abandon') {
        checkPayload(decision.evidence);
        if (a.state !== 'uncertain') fail('reconciliation_not_required');
        const updated = await transition(db, tenant, a, 'abandoned', {
          evidence: decision.evidence,
          principal,
        });
        await record(db, tenant, a.run_id, 'failed', 'run.failed', null, {
          reason: 'action_abandoned',
          action_id: a.action_id,
        });
        return updated;
      }
      if (a.state !== 'review' || run.state !== 'running' || a.proposal?.revision !== decision.revision)
        fail('stale_approval');
      const approved = decision.decision === 'approve';
      await db.query(
        'UPDATE runner_actions SET approval=$4 WHERE tenant_id=$1 AND run_id=$2 AND action_id=$3',
        [tenant, a.run_id, a.action_id, approved ? decision.revision : null],
      );
      return transition(db, tenant, a, approved ? 'queued' : 'rejected', {
        decision: decision.decision,
        revision: decision.revision,
        principal,
      });
    });
  }

  async contact(header: string | undefined, input: unknown) {
    const hash = expectToken(header, 'hxr_');
    const m = z
      .discriminatedUnion('op', [
        z.object({ op: z.literal('poll') }).strict(),
        held.extend({ op: z.literal('begin'), proposal: proposal.nullable() }),
        held.extend({ op: z.literal('heartbeat') }),
        held.extend({ op: z.literal('decline') }),
        held.extend({ op: z.literal('uncertain') }),
        held.extend({ op: z.literal('receipt'), receipt: result }),
      ])
      .parse(input);
    return transaction(this.pool, async (db) => {
      const device = (
        await db.query(
          `UPDATE connected_runners SET last_seen=clock_timestamp()
        WHERE token_digest=$1 AND revoked_at IS NULL AND expires_at>clock_timestamp() RETURNING tenant_id,id`,
          [hash],
        )
      ).rows[0];
      if (!device) fail('runner_unauthorized', 401);
      const { tenant_id: tenant, id } = device;
      const key =
        m.op === 'poll'
          ? (
              await db.query(
                `SELECT run_id,action_id FROM runner_actions
        WHERE tenant_id=$1 AND runner_id=$2 AND ${active}`,
                [tenant, id],
              )
            ).rows[0]
          : m;
      if (!key) return { op: 'idle' };
      const run = await read(db, tenant, key.run_id, true);
      const a = await action(db, tenant, key);
      if (a.runner_id !== id) fail('runner_action_not_found', 404);
      const params = [tenant, a.run_id, a.action_id];
      if (m.op === 'poll') {
        if (a.state === 'uncertain') return { op: 'blocked' };
        if (a.state === 'running') return { op: 'reconcile', action: a };
        if (run.state !== 'running' || (a.state !== 'queued' && !(a.state === 'leased' && !a.fresh)))
          return { op: 'idle' };
        const offer = await db.query(
          `UPDATE runner_actions SET state='leased',lease_id=$4,
          lease_until=clock_timestamp()+interval '30 seconds',updated_at=clock_timestamp()
          WHERE tenant_id=$1 AND run_id=$2 AND action_id=$3 RETURNING ${internal}`,
          [...params, randomUUID()],
        );
        return { op: 'offer', action: offer.rows[0] };
      }
      if (m.lease_id !== a.lease_id) fail('stale_lease');
      if (m.op === 'decline') {
        if (a.state !== 'leased' || !a.fresh) fail('stale_lease');
        await transition(db, tenant, a, 'rejected', { reason: 'local_policy' });
        return { op: 'rejected' };
      }
      if (m.op === 'begin') {
        if (run.state !== 'running' || a.state !== 'leased' || !a.fresh) fail('stale_lease');
        if (a.mode === 'git') {
          if (!m.proposal) fail('revision_required');
          if (
            a.approval !== m.proposal.revision ||
            a.proposal?.base !== m.proposal.base ||
            a.proposal?.patch !== m.proposal.patch
          ) {
            await db.query(
              `UPDATE runner_actions SET proposal=$4,approval=NULL,lease_id=NULL
              WHERE tenant_id=$1 AND run_id=$2 AND action_id=$3`,
              [...params, m.proposal],
            );
            await transition(db, tenant, a, 'review', { proposal: m.proposal });
            return { op: 'review' };
          }
        } else if (m.proposal) fail('unexpected_revision');
        await transition(db, tenant, a, 'running', { revision: a.approval });
        return { op: 'execute' };
      }
      if (m.op === 'receipt') {
        const prior = (
          await db.query(
            `SELECT receipt=$4::jsonb AS same FROM runner_actions
          WHERE tenant_id=$1 AND run_id=$2 AND action_id=$3 AND receipt IS NOT NULL`,
            [...params, m.receipt],
          )
        ).rows[0];
        if (prior) {
          if (!prior.same) fail('receipt_conflict');
          return { op: 'recorded' };
        }
      }
      if (a.state !== 'running') fail('action_not_running');
      if (m.op === 'heartbeat') return { op: run.state === 'cancelling' ? 'cancel' : 'continue' };
      if (m.op === 'uncertain') {
        await transition(db, tenant, a, 'uncertain', { reason: 'missing_local_receipt' });
        return { op: 'blocked' };
      }
      const receipt = m.receipt;
      if (receipt.state === 'cancelled' && run.state !== 'cancelling') fail('cancel_not_requested');
      await db.query(
        `UPDATE runner_actions SET receipt=$4 WHERE tenant_id=$1 AND run_id=$2 AND action_id=$3`,
        [...params, receipt],
      );
      await transition(db, tenant, a, receipt.state, { receipt });
      if (run.state === 'cancelling') {
        const state = receipt.state === 'succeeded' ? 'completed' : receipt.state;
        await record(db, tenant, a.run_id, state, 'run.' + state, null, {
          action_id: a.action_id,
          runner_id: id,
          receipt,
        });
      }
      return { op: 'recorded' };
    });
  }
}
