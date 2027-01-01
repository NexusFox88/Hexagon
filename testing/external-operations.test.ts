import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { tokenDigest } from '../modules/credentials/api-auth.js';
import { openDatabase } from '../modules/storage/database.js';
import { createServer } from '../apps/control-plane/server.js';
import { Hexagon } from '../sdk/typescript/index.js';

describe.skipIf(!process.env.TEST_DATABASE_URL)('host operation receipts', () => {
  const tenant = randomUUID(),
    token = randomUUID();
  let pool: ReturnType<typeof openDatabase>, app: ReturnType<typeof createServer>;
  let owner: Hexagon, client: Hexagon, other: Hexagon, url: string;
  beforeAll(async () => {
    pool = openDatabase(process.env.TEST_DATABASE_URL!);
    app = createServer(pool);
    url = await app.listen({ host: '127.0.0.1', port: 0 });
    for (const id of [tenant, randomUUID()]) {
      await pool.query('INSERT INTO tenants(id,name) VALUES ($1,$1)', [id]);
      for (const role of ['application', 'owner']) {
        const key = id === tenant && role === 'application' ? token : randomUUID();
        await pool.query("INSERT INTO api_keys(digest,tenant_id,label,role) VALUES ($1,$2,'op',$3)", [
          tokenDigest(key),
          id,
          role,
        ]);
        if (id !== tenant) other = new Hexagon(url, key);
        else if (role === 'owner') owner = new Hexagon(url, key);
        else client = new Hexagon(url, key);
      }
    }
  });
  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });
  it('keeps retries read-only when permission is withdrawn and audits attempts separately', async () => {
    const job = await client.track('order', randomUUID());
    let row: import('../sdk/typescript/index.js').OperationReceipt<string> | null = null;
    let allowed = true, reads = 0;
    const attempt = () => job.effect('charge', {
      intent: 'invoice_v1',
      authorize: () => allowed,
      execute: grant => {
        if (!allowed || row) throw new Error('unexpected_write');
        row = { ...grant, outcome: 'applied', receipt_id: randomUUID(), stop_id: randomUUID(), reply: 'first' };
        throw new Error('response_lost');
      },
      lookup: () => ++reads <= 3 ? null : row,
      maxReads: 3, delayMs: 0,
    });
    await expect(attempt()).rejects.toThrow('response_lost');
    allowed = false;
    expect(await attempt()).toEqual({ outcome: 'unknown', reads: 3 });
    await expect(job.finish()).rejects.toThrow(/operation_pending/);
    expect(await attempt()).toMatchObject({ outcome: 'applied', reply: 'first' });
    expect(await attempt()).toMatchObject({ outcome: 'applied', reply: 'first' });
    const ledger = job.effectMetrics.snapshot();
    expect(ledger).toEqual({ execution_attempts: 1, confirmed_effects: 1, recovered_receipts: 2,
      unauthorized_attempts: 0, blocked_attempts: 0, unknown_outcomes: 2, reconciliation_reads: 5 });
    job.effectMetrics.recordUnauthorizedAttempt();
    expect(job.effectMetrics.snapshot().unauthorized_attempts).toBe(1);
    expect(ledger.unauthorized_attempts).toBe(0);
    await job.finish();
  });

  it('keeps rejected effects terminal and never consumes a pending owner review', async () => {
    const job = await client.track('shop', randomUUID());
    const forbidden = () => { throw new Error('unexpected_callback'); };
    await job.operation('review').request('purchase');
    const options = { intent: 'purchase', authorize: forbidden, execute: forbidden, lookup: forbidden };
    expect((await job.effect('review', options)).outcome).toBe('blocked');
    expect((await job.effect('declined', { ...options, authorize: () => false })).outcome).toBe('blocked');
    expect(await job.operation('declined').read()).toBeNull();
    let denied: import('../sdk/typescript/index.js').OperationReceipt<string> | null = null;
    const result = await job.effect('order', {
      intent: 'purchase', authorize: () => true,
      execute: grant => {
        denied = { ...grant, outcome: 'not_applied', stop_id: randomUUID(), receipt_id: randomUUID(), reply: 'declined' };
      }, lookup: () => denied,
    });
    expect(result).toMatchObject({ outcome: 'not_applied', reply: 'declined' });
    expect(await job.effect('order', { ...options, lookup: () => denied })).toEqual(result);
    expect(job.effectMetrics.snapshot()).toMatchObject({ execution_attempts: 1, confirmed_effects: 0, blocked_attempts: 2 });
  });

  it('grants once, checks evidence, allows distinct writes, and fences legacy finishes', async () => {
    const job = await client.track('worker', randomUUID());
    const op = job.operation('first');
    expect(await op.read()).toBeNull();
    const generation = randomUUID();
    const race = await Promise.allSettled(Array.from({ length: 12 }, () => op.claim('change1', generation)));
    expect(race.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const snap = (await op.read())!;
    expect(snap.state).toBe('active');
    await expect(op.claim('change2')).rejects.toThrow(/intent_conflict/);
    await expect(op.claim('change1')).rejects.toThrow(/generation_conflict/);
    await expect(job.finish()).rejects.toThrow(/operation_pending/);
    await expect(other.tracked(job.id)).rejects.toThrow();
    await expect(other.request('GET', '/external-runs/' + job.id + '/operations')).rejects.toThrow(
      /not_found/,
    );
    await expect(job.emit('spoof', 'operation.applied')).rejects.toThrow();
    const proof = { receipt_id: randomUUID(), stop_id: randomUUID(), outcome: 'applied' as const };
    await expect(op.resolve({ ...snap, version: '1' }, proof)).rejects.toThrow(/version_conflict/);
    await expect(op.resolve(snap, { ...proof, stop_id: proof.receipt_id })).rejects.toThrow();
    const second = job.operation('second');
    const another = await second.claim('change1');
    await op.resolve(snap, proof);
    await expect(second.resolve(another, proof)).rejects.toThrow(/receipt_conflict/);
    await expect(job.finish()).rejects.toThrow(/operation_pending/);
    await second.resolve(another, { ...proof, receipt_id: randomUUID() });
    await job.finish();
    expect((await op.resolve(snap, proof)).state).toBe('applied');
    expect((await client.externalEvents(job.id)).events.map((e) => e.type)).toEqual([
      'run.started',
      'operation.active',
      'operation.active',
      'operation.applied',
      'operation.applied',
      'run.completed',
    ]);
  });
  it('requires an owner decision and invalidates pending authorizations on stop', async () => {
    const job = await client.track('worker', randomUUID());
    const op = job.operation('prepare'),
      admin = (await owner.tracked(job.id)).operation('prepare');
    const request = await op.request('v1');
    await expect(op.decide(request, true)).rejects.toThrow();
    await expect(op.claim(request)).rejects.toThrow();
    const approved = await admin.decide(request, true);
    await expect(op.claim(request)).rejects.toThrow();
    await job.operation('waiting').request('v2');
    await client.cancelExternalRun(job.id);
    expect((await op.read())?.state).toBe('denied');
    expect((await job.operation('waiting').read())?.state).toBe('denied');
    await expect(op.claim(approved)).rejects.toThrow();
  });
  it('rejects stale approvals, cross-operation decisions and mismatched generations', async () => {
    const job = await owner.track('approval', randomUUID());
    const op = job.operation('write'),
      point = await op.request('version1');
    await expect(job.operation('other').decide(point, true)).rejects.toThrow();
    await expect(op.decide({ ...point, generation: randomUUID() }, true)).rejects.toThrow();
    await pool.query('UPDATE external_operations SET expires_at=now() WHERE tenant_id=$1 AND run_id=$2', [
      tenant,
      job.id,
    ]);
    await expect(op.decide(point, true)).rejects.toThrow(/unavailable/);
    await op.decide(point, false);
    await expect(op.claim(point)).rejects.toThrow();
    await job.finish('failed');
  });
  it('shares a Python claim and TypeScript receipt across clients', async () => {
    const job = await client.track('python', randomUUID());
    const code = `from hexagon import Hexagon
import json,sys
base,key,run=json.load(sys.stdin)
op=Hexagon(base,key).tracked(run).operation("send")
assert op.read() is None
assert op.claim("delivery1")["state"]=="active"`;
    const child = spawn('python3', ['-c', code], {
      env: { ...process.env, PYTHONPATH: 'sdk/python', NO_PROXY: '127.0.0.1' },
    });
    child.stdin.end(JSON.stringify([url, token, job.id]));
    expect(await new Promise((resolve) => child.once('close', resolve))).toBe(0);
    const op = job.operation('send');
    await op.resolve((await op.read())!, {
      outcome: 'not_applied',
      receipt_id: randomUUID(),
      stop_id: randomUUID(),
    });
    await job.finish('failed');
  });
  it('separates a failed child, durable delivery and one confirmed consumption', async () => {
    const parent = await client.track('parent', randomUUID(), { workspace: 'abc' });
    const sibling = await client.track('parent', randomUUID(), { workspace: 'abc' });
    const child = await client.track('child', randomUUID(), { workspace: 'abc' });
    const wrong = await client.track('parent', randomUUID(), { workspace: 'different' });
    const foreign = await other.track('parent', randomUUID(), { workspace: 'abc' });
    await expect(parent.receive(child.id)).rejects.toThrow(/child_not_terminal/);
    await child.finish('failed');
    await expect(wrong.receive(child.id)).rejects.toThrow(/binding/);
    await expect(foreign.receive(child.id)).rejects.toThrow(/not_found/);
    await expect(parent.operation('inbox_' + child.id).claim('forged')).rejects.toThrow(/reserved/);
    const { operation: card, received } = await parent.receive(child.id);
    expect(received).toBe(true);
    await expect(sibling.receive(child.id)).rejects.toThrow(/bound/);
    const reopened = await client.tracked(parent.id);
    expect((await reopened.receive(child.id)).received).toBe(false);
    const op = reopened.operation(card.operation_id);
    const grant = await op.claim(card);
    expect((await parent.receive(child.id)).operation.state).toBe('active');
    await expect(op.claim(card)).rejects.toThrow();
    const proof = { outcome: 'applied' as const, receipt_id: randomUUID(), stop_id: randomUUID() };
    await op.resolve(grant, proof);
    await expect(op.resolve({ ...grant, version: card.version }, proof)).rejects.toThrow(/version/);
    expect((await parent.receive(child.id)).operation.state).toBe('applied');
    await parent.finish('failed');
  });
  it('allows an owner to revoke an unused grant and blocks stale decisions', async () => {
    const job = await client.track('review', randomUUID());
    const op = (await owner.tracked(job.id)).operation('gate');
    const allowed = await op.decide(await op.request('patch'), true);
    await op.decide(allowed, false);
    await expect(op.claim(allowed)).rejects.toThrow();
    await job.finish('failed');
  });
  it('runs the effect once and leaves missing evidence open', async () => {
    const job = await client.track('worker', randomUUID());
    const op = job.operation('write');
    let effects = 0;
    const lost = async () => {
      effects++;
      throw new Error('lost');
    };
    await expect(op.perform('v1', lost)).rejects.toThrow(/lost/);
    expect((await op.perform('v1', lost)).state).toBe('active');
    await expect(op.perform('v2', lost)).rejects.toThrow(/intent/);
    expect(effects).toBe(1);
  });
  it('waits for a specific approval even when a later wake uses another worker', async () => {
    const job = await client.track('review', randomUUID());
    const op = job.operation('write');
    const review = { generation: randomUUID() };
    let calls = 0;
    const execute = async () => {
      calls++;
      return { outcome: 'applied' as const, stop_id: randomUUID(), receipt_id: randomUUID() };
    };
    const pending = await op.perform('v1', execute, review);
    expect((await op.perform('v1', execute, review)).state).toBe('waiting');
    await (await owner.tracked(job.id)).operation('write').decide(pending, true);
    await expect(op.perform('v1', execute, { generation: randomUUID() })).rejects.toThrow(/generation/);
    expect((await op.perform('v1', execute)).state).toBe('approved');
    expect(calls).toBe(0);
    expect((await op.perform('v1', execute, review)).state).toBe('applied');
    expect((await op.perform('v1', execute, review)).state).toBe('applied');
    expect(calls).toBe(1);
  });
  it('settles concurrent receipt reads once and keeps business replies private', async () => {
    const job = await client.track('worker', randomUUID());
    const op = job.operation('reserve');
    const grant = await op.claim('v1');
    const receipt = {
      ...grant, outcome: 'applied' as const, receipt_id: randomUUID(), stop_id: randomUUID(),
      reply: { id: 'private-booking' },
    };
    const unexpected = () => { throw new Error('unexpected_lookup'); };
    await expect(op.recover('other', unexpected)).rejects.toThrow(/intent_conflict/);
    await expect(op.recover('v1', unexpected, { maxReads: 0 })).rejects.toThrow(/budget/);
    await expect(op.recover('v1', () => ({ ...receipt, operation_id: 'else' }))).rejects.toThrow(/mismatch/);
    await expect(op.recover('v1', () => { throw new Error('offline'); })).rejects.toThrow('offline');
    expect((await op.read())?.state).toBe('active');
    const waiting = job.operation('review');
    await waiting.request('v2');
    await expect(waiting.recover('v2', unexpected)).rejects.toThrow(/not_dispatched/);
    await expect(other.externalRun(job.id)).rejects.toThrow(/not_found/);
    let ready!: () => void;
    const barrier = new Promise<void>(resolve => { ready = resolve; });
    let count = 0;
    const load = async () => {
      if (++count === 2) ready();
      await barrier;
      return receipt;
    };
    const [a, b] = await Promise.all([op.recover('v1', load), op.recover('v1', load)]);
    expect(a).toEqual(b);
    expect(a).toMatchObject({ outcome: 'applied', reply: receipt.reply });
    await expect(op.recover('v1', () => ({ ...receipt, stop_id: randomUUID() }))).rejects.toThrow(/mismatch/);
    const rows = [];
    for await (const row of job.replay()) rows.push(row);
    expect(rows.filter(e => e.type === 'operation.applied')).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain('private-booking');
    expect(await op.recover('v1', () => null)).toEqual({ outcome: 'unknown', reads: 1 });
  });
});
