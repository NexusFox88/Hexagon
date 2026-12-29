import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { createServer } from '../apps/control-plane/server.js';
import { tokenDigest } from '../modules/credentials/api-auth.js';
import { openDatabase } from '../modules/storage/database.js';
const { Hexagon } = (await import(
  process.env.HEXAGON_TEST_TS_MODULE || '../sdk/typescript/index.js'
)) as typeof import('../sdk/typescript/index.js');
type Client = InstanceType<typeof Hexagon>;

const spec = {
  protocol: 1,
  workspace_ref: 'build',
  platform: 'linux',
  tasks: [
    { id: 'verify', profile: '1'.repeat(64), mode: 'fixed' },
    { id: 'review', profile: '2'.repeat(64), mode: 'git' },
    { id: 'delivery', profile: 'd'.repeat(64), mode: 'git', delivery: true },
  ],
};
const proposal = { base: '0'.repeat(40), patch: '3'.repeat(64), revision: '4'.repeat(64) };
const receipt = {
  exit_code: 0,
  state: 'succeeded',
  duration_ms: 200,
  reason: 'exit',
  stopped: true,
  output_sha256: '1'.repeat(64),
};
const blocked = { status: 403 };

describe.skipIf(!process.env.TEST_DATABASE_URL)('connected runner delivery fences', () => {
  const tenant = randomUUID();
  let pool: ReturnType<typeof openDatabase>, app: ReturnType<typeof createServer>, base: string;
  let admin: Client, other: Client, backend: Client;
  beforeAll(async () => {
    pool = openDatabase(process.env.TEST_DATABASE_URL!);
    app = createServer(pool);
    base = await app.listen({ host: '127.0.0.1', port: 0 });
    async function identity(id: string, role: string) {
      const token = randomUUID();
      await pool.query('INSERT INTO tenants(id,name) VALUES ($1,$1) ON CONFLICT DO NOTHING', [id]);
      await pool.query("INSERT INTO api_keys(digest,tenant_id,label,role) VALUES ($1,$2,'test',$3)", [
        tokenDigest(token),
        id,
        role,
      ]);
      return new Hexagon(base, token);
    }
    admin = await identity(tenant, 'owner');
    backend = await identity(tenant, 'application');
    other = await identity(randomUUID(), 'owner');
  });
  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });
  const send = (token: string, body: unknown) =>
    new Hexagon(base, token).request('POST', '/runner/contact', body);
  const pair = (code: string, body: unknown = spec) =>
    new Hexagon(base, code).request('POST', '/runner/pair', body);
  const create = async (workspace_ref = 'build') =>
    (await backend.createExternalRun({ executor: 'ci', external_id: randomUUID(), workspace_ref })).id;

  async function setup(task = 'verify') {
    const { code } = await admin.inviteRunner('build');
    const { token, id } = await pair(code);
    const run = await create();
    const input = { runner_id: id, task, action_id: 'a' };
    const contact = (op: string, data = {}) => send(token, { op, ...data });
    const dispatch = () => backend.dispatchAction(run, input);
    const hold = async () => {
      const { action } = await contact('poll');
      return { run_id: run, action_id: 'a', lease_id: action.lease_id };
    };
    return { contact, hold, dispatch, run, input, id, token };
  }

  it('starts from the console atomically and restricts device activity to its owner', async () => {
    const a = await setup();
    const input = { runner_id: a.id, external_id: randomUUID(), workspace_ref: 'build', task: 'verify' };
    const begin = (body = input) => admin.request('POST', '/runners/start', body);
    await expect(backend.request('POST', '/runners/start', input)).rejects.toMatchObject(blocked);
    const [one, two] = await Promise.all([begin(), begin()]);
    expect(one.id).toEqual(two.id);
    const busy = { ...input, external_id: randomUUID() };
    await expect(begin(busy)).rejects.toMatchObject({ code: 'runner_or_run_busy' });
    expect(
      (await admin.listExternalRuns({ executor: 'console', external_id: busy.external_id })).runs,
    ).toHaveLength(0);
    await expect(backend.request('GET', '/runners/activity')).rejects.toMatchObject(blocked);
    const { runs } = await admin.request('GET', '/runners/activity?offset=0');
    expect(runs[0]).toMatchObject({ run_id: one.id, task: 'verify', state: 'queued' });
    expect((await other.request('GET', '/runners/activity')).runs).toHaveLength(0);
    await admin.cancelExternalRun(one.id);
  });

  it('keeps patch bytes owner-only, rejects command drift and seals a local commit once', async () => {
    const a = await setup('delivery');
    await a.dispatch();
    const held = await a.hold();
    const review = {
      diff: '+ owner preview bytes',
      command: ['pytest', '--junitxml', '{report}'],
      remote: null,
      branch: 'main',
      can_repair: false,
    };
    const patch = tokenDigest(review.diff);
    const revision = tokenDigest(JSON.stringify([a.id, a.run, 'a', 'd'.repeat(64), proposal.base, patch]));
    const input = { ...held, proposal: { ...proposal, patch, revision }, review };
    await expect(
      a.contact('begin', { ...input, review: { ...review, diff: '+ changed' } }),
    ).rejects.toMatchObject({ code: 'patch_digest_mismatch' });
    expect((await a.contact('begin', input)).op).toBe('review');
    expect((await admin.runnerActions(a.run)).actions[0]?.review).toEqual(review);
    expect((await backend.runnerActions(a.run)).actions[0]).not.toHaveProperty('review');
    expect(JSON.stringify(await backend.externalEvents(a.run))).not.toContain(review.diff);
    await expect(other.runnerActions(a.run)).rejects.toMatchObject({ status: 404 });
    await expect(backend.deliverAction(a.run, 'a', 'commit', revision)).rejects.toMatchObject(blocked);
    await admin.decideAction(a.run, 'a', { decision: 'approve', revision });
    const lease = await a.hold();
    await expect(
      a.contact('begin', { ...input, ...lease, review: { ...review, command: ['other'] } }),
    ).rejects.toMatchObject({ code: 'stale_approval' });
    expect((await a.contact('begin', { ...input, ...lease })).op).toBe('execute');
    await expect(a.contact('receipt', { ...lease, receipt })).rejects.toMatchObject({
      code: 'tests_required',
    });
    await a.contact('receipt', {
      ...lease,
      receipt: { ...receipt, tests: { total: 3, failed: 0, skipped: 0 } },
    });
    await expect(admin.deliverAction(a.run, 'a', 'commit', '0'.repeat(64))).rejects.toMatchObject({
      code: 'stale_approval',
    });
    await admin.deliverAction(a.run, 'a', 'commit', revision);
    await expect(admin.deliverAction(a.run, 'a', 'keep', revision)).rejects.toMatchObject({
      code: 'delivery_already_decided',
    });
    const { action } = await a.contact('poll');
    const child = { run_id: a.run, action_id: action.action_id, lease_id: action.lease_id };
    await a.contact('begin', { ...child, proposal: null });
    await a.contact('receipt', { ...child, receipt: { ...receipt, commit: 'a'.repeat(40) } });
    await expect(admin.deliverAction(a.run, action.action_id, 'push', revision)).rejects.toMatchObject({
      status: 409,
    });
    for (let n = 0; n < 2; n++)
      expect(await admin.deliverAction(a.run, action.action_id, 'keep', revision)).toMatchObject({
        state: 'completed',
      });
    expect(
      (await backend.externalEvents(a.run)).events.filter((e) => e.type === 'run.completed'),
    ).toHaveLength(1);
  });

  it('consumes an invitation exactly once and checks role, expiry and workspace', async () => {
    await expect(backend.inviteRunner('build')).rejects.toMatchObject(blocked);
    const { code } = await admin.inviteRunner('build');
    await expect(pair(code, { ...spec, workspace_ref: 'wrong' })).rejects.toMatchObject({ status: 401 });
    const attempts = await Promise.allSettled([pair(code), pair(code)]);
    expect(attempts.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const expired = await admin.inviteRunner('build');
    await pool.query(
      "UPDATE runner_invitations SET expires_at=now()-interval '1 second' WHERE digest=$1 AND tenant_id=$2",
      [tokenDigest(expired.code), tenant],
    );
    await expect(pair(expired.code)).rejects.toMatchObject({ status: 401 });
    const devices = await admin.listRunners();
    expect(JSON.stringify(devices)).not.toContain('token');
    expect((await other.listRunners()).runners).toHaveLength(0);
  });

  it('keeps queued work offline, refreshes presence, and expires device credentials', async () => {
    const a = await setup();
    const status = async () => (await admin.listRunners()).runners.find((r) => r.id === a.id)?.status;
    await pool.query(
      "UPDATE connected_runners SET last_seen=now()-interval '1 minute' WHERE tenant_id=$1 AND id=$2",
      [tenant, a.id],
    );
    expect(await status()).toBe('offline');
    expect((await a.dispatch()).state).toBe('queued');
    await a.hold();
    expect(await status()).toBe('online');
    await pool.query(
      "UPDATE connected_runners SET expires_at=now()-interval '1 minute' WHERE tenant_id=$1 AND id=$2",
      [tenant, a.id],
    );
    await expect(a.contact('poll')).rejects.toMatchObject({ status: 401 });
    expect(await status()).toBe('expired');
    await admin.revokeRunner(a.id);
    expect((await a.dispatch()).state).toBe('rejected');
  });

  it('only exposes locally registered tasks within the authorized scope', async () => {
    const a = await setup(),
      b = await setup();
    const otherRoot = await create('wrong');
    await expect(backend.dispatchAction(otherRoot, a.input)).rejects.toMatchObject(blocked);
    await expect(backend.dispatchAction(a.run, { ...a.input, task: 'missing' })).rejects.toMatchObject(
      blocked,
    );
    await expect(
      backend.request('POST', '/external-runs/' + a.run + '/actions', { ...a.input, argv: ['unexpected'] }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(other.dispatchAction(a.run, a.input)).rejects.toMatchObject({ status: 404 });
    await expect(other.runnerActions(a.run)).rejects.toMatchObject({ status: 404 });
    await expect(other.revokeRunner(a.id)).rejects.toMatchObject({ status: 404 });
    await expect(backend.revokeRunner(a.id)).rejects.toMatchObject(blocked);
    await expect(new Hexagon(base, a.token).externalRun(a.run)).rejects.toMatchObject({ status: 401 });
    await expect(
      backend.appendExternalEvent(a.run, { source_id: '1', type: 'runner.succeeded', data: {} }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      backend.appendExternalEvent(a.run, {
        source_id: '2',
        type: 'note',
        data: { note: 'hxr_' + 'a'.repeat(30) },
      }),
    ).rejects.toMatchObject({ status: 400 });
    const [one, two] = await Promise.all([a.dispatch(), a.dispatch()]);
    expect(one).toEqual(two);
    const held = await a.hold();
    await expect(b.contact('begin', { ...held, proposal: null })).rejects.toMatchObject({ status: 404 });
    await expect(backend.dispatchAction(b.run, a.input)).rejects.toMatchObject({
      code: 'runner_or_run_busy',
    });
    await expect(backend.dispatchAction(a.run, { ...b.input, action_id: 'second' })).rejects.toMatchObject({
      code: 'runner_or_run_busy',
    });
    await admin.revokeRunner(a.id);
    await expect(a.contact('poll')).rejects.toMatchObject({ status: 401 });
    expect((await a.dispatch()).state).toBe('rejected');
  });

  it('reissues only pre-start leases, rejects stale messages and reconciles a lost receipt once', async () => {
    const a = await setup();
    await a.dispatch();
    const first = await a.hold();
    expect((await a.contact('poll')).op).toBe('idle');
    const expire = () =>
      pool.query(
        "UPDATE runner_actions SET lease_until=now()-interval '1 second' WHERE tenant_id=$1 AND run_id=$2",
        [tenant, a.run],
      );
    await expire();
    const second = await a.hold();
    expect(first.lease_id).not.toEqual(second.lease_id);
    await expect(a.contact('begin', { ...first, proposal: null })).rejects.toMatchObject({
      code: 'stale_lease',
    });
    expect((await a.contact('begin', { ...second, proposal: null })).op).toBe('execute');
    await expire();
    expect((await a.contact('poll')).op).toBe('reconcile');
    await expect(a.contact('begin', { ...second, proposal: null })).rejects.toMatchObject({ status: 409 });
    await expect(a.contact('receipt', { ...first, receipt })).rejects.toMatchObject({ status: 409 });
    await expect(
      backend.finishExternalRun(a.run, { state: 'completed', source_id: 'early', data: {} }),
    ).rejects.toMatchObject({ code: 'runner_receipt_required' });
    await a.contact('receipt', { ...second, receipt });
    await a.contact('receipt', { ...second, receipt });
    await expect(
      a.contact('receipt', { ...second, receipt: { ...receipt, duration_ms: 999 } }),
    ).rejects.toMatchObject({ code: 'receipt_conflict' });
    const events = (await backend.externalEvents(a.run)).events;
    expect(events.filter((e) => e.type === 'runner.succeeded')).toHaveLength(1);
    expect((await a.dispatch()).receipt).toEqual(receipt);
  });

  it('makes approval owner-only and binds the decision to the current action and revision', async () => {
    const a = await setup('review');
    await a.dispatch();
    const held = await a.hold();
    await expect(a.contact('begin', { ...held, proposal: null })).rejects.toMatchObject({
      code: 'revision_required',
    });
    expect((await a.contact('begin', { ...held, proposal })).op).toBe('review');
    const decision = { decision: 'approve' as const, revision: proposal.revision };
    await expect(backend.decideAction(a.run, 'a', decision)).rejects.toMatchObject(blocked);
    await expect(
      admin.decideAction(a.run, 'a', { ...decision, revision: 'a'.repeat(64) }),
    ).rejects.toMatchObject({ code: 'stale_approval' });
    await admin.decideAction(a.run, 'a', decision);
    const updated = { ...proposal, base: '1'.repeat(40), revision: 'f'.repeat(64) };
    expect((await a.contact('begin', { ...(await a.hold()), proposal: updated })).op).toBe('review');
    await admin.decideAction(a.run, 'a', { decision: 'reject', revision: updated.revision });
    expect((await a.contact('poll')).op).toBe('idle');
    await expect(
      backend.finishExternalRun(a.run, { source_id: 'fake', state: 'completed', data: {} }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('requires a device receipt to complete cancellation and seals a pre-start cancellation', async () => {
    const a = await setup();
    await a.dispatch();
    const first = await a.hold();
    expect((await backend.cancelExternalRun(a.run)).state).toBe('cancelled');
    await expect(a.contact('begin', { ...first, proposal: null })).rejects.toMatchObject({ status: 409 });
    const b = await setup();
    await b.dispatch();
    const held = await b.hold();
    await b.contact('begin', { ...held, proposal: null });
    expect((await backend.cancelExternalRun(b.run)).state).toBe('cancelling');
    expect((await b.contact('heartbeat', held)).op).toBe('cancel');
    await expect(
      backend.finishExternalRun(b.run, {
        source_id: 'fake',
        state: 'cancelled',
        data: { stop_receipt: 'x' },
      }),
    ).rejects.toMatchObject({ status: 409 });
    const stopped = { ...receipt, state: 'cancelled', reason: 'cancel', exit_code: 1 };
    await expect(
      b.contact('receipt', { ...held, receipt: { ...stopped, stopped: false } }),
    ).rejects.toMatchObject({ status: 400 });
    expect((await backend.externalRun(b.run)).state).toBe('cancelling');
    await b.contact('receipt', { ...held, receipt: stopped });
    expect((await backend.externalRun(b.run)).state).toBe('cancelled');
  });

  it('keeps an unknown action fenced even after pairing another device', async () => {
    const a = await setup(),
      b = await setup();
    await a.dispatch();
    const held = await a.hold();
    await a.contact('begin', { ...held, proposal: null });
    await admin.revokeRunner(a.id);
    expect((await a.dispatch()).state).toBe('uncertain');
    await expect(backend.dispatchAction(a.run, { ...b.input, action_id: 'second' })).rejects.toMatchObject({
      code: 'runner_or_run_busy',
    });
    await expect(a.contact('receipt', { ...held, receipt })).rejects.toMatchObject({ status: 401 });
    await admin.decideAction(a.run, 'a', {
      decision: 'abandon',
      verified_stopped: true,
      evidence: 'checked-1',
    });
    expect((await backend.externalRun(a.run)).state).toBe('failed');
  });
});
