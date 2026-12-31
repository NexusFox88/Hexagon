import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { tokenDigest } from '../modules/credentials/api-auth.js';
import { openDatabase } from '../modules/storage/database.js';
import { createServer } from '../apps/control-plane/server.js';
import type { TimelineEvent } from '../sdk/typescript/index.js';
const { Hexagon } = (await import(
  process.env.HEXAGON_TEST_TS_MODULE || '../sdk/typescript/index.js'
)) as typeof import('../sdk/typescript/index.js');
type Client = InstanceType<typeof Hexagon>;

const batch = () => ({ executor: 'report-export', external_id: randomUUID(), workspace_ref: 'quarterly' });
const chunk = { source_id: 'chunk-1', type: 'batch.exported', data: { rows: 10 } };
const done = { source_id: 'result', state: 'completed' as const, data: { rows: 10 } };
async function collect<T>(it: AsyncIterable<T>) {
  const out: T[] = [];
  for await (const item of it) out.push(item);
  return out;
}

describe.skipIf(!process.env.TEST_DATABASE_URL)('external execution', () => {
  const tenant = randomUUID(),
    token = randomUUID();
  let pool: ReturnType<typeof openDatabase>, app: ReturnType<typeof createServer>;
  let client: Client, other: Client, base: string;
  beforeAll(async () => {
    pool = openDatabase(process.env.TEST_DATABASE_URL!);
    app = createServer(pool);
    base = await app.listen({ host: '127.0.0.1', port: 0 });
    async function application(t: string, key: string) {
      await pool.query('INSERT INTO tenants(id,name) VALUES ($1,$1)', [t]);
      await pool.query(
        "INSERT INTO api_keys(digest,tenant_id,label,role) VALUES ($1,$2,'test','application')",
        [tokenDigest(key), t],
      );
      return new Hexagon(base, key);
    }
    client = await application(tenant, token);
    other = await application(randomUUID(), randomUUID());
  });
  afterAll(async () => {
    await app?.close();
    await pool?.end();
  });

  it('runs one lazy source across racing producers and only projects safe structure', async () => {
    const job = randomUUID();
    const [a, b] = await Promise.all([client.track('export', job), client.track('export', job)]);
    expect(b!.id).toBe(a!.id);
    expect((await client.tracked(a!.id)).id).toBe(a!.id);
    let calls = 0;
    const stream = () => {
      calls++;
      return [
        { type: 'tool_call', arguments: 'private' },
        { type: 'token', content: 'private' },
        { type: 'private' },
      ];
    };
    const outcomes = await Promise.allSettled([a!.capture(stream), b!.capture(stream)]);
    expect(calls).toBe(1);
    expect(outcomes.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    await a!.capture(() => [{ rows: 7 }], {
      phase: 'report',
      mapper: (event) => ({ type: 'report.rows', data: { count: event.rows } }),
    });
    await b!.finish();
    await expect(a!.capture(stream)).rejects.toThrow('agent_not_running');
    expect(calls).toBe(1);
    const events = (await client.externalEvents(a!.id)).events;
    expect(events.map((e) => e.type)).toEqual([
      'run.started',
      'agent.claimed',
      'agent.tool_call',
      'agent.claimed',
      'report.rows',
      'run.completed',
    ]);
    expect(JSON.stringify(events)).not.toContain('private');
    expect((await a!.page('4')).events).toEqual([
      { id: '5', type: 'report.rows' },
      { id: '6', type: 'run.completed' },
    ]);
    await expect(other.externalRun(a!.id)).rejects.toMatchObject({ status: 404 });
  });

  it('deduplicates concurrent starts without creating managed work or crossing tenants', async () => {
    const spec = batch();
    const runs = await Promise.all(Array.from({ length: 8 }, () => client.createExternalRun(spec)));
    const { id } = runs[0]!;
    expect(new Set(runs.map((r) => r.id)).size).toBe(1);
    expect((await client.listExternalRuns(spec)).runs).toEqual([runs[0]]);
    expect((await client.externalEvents(id)).events).toMatchObject([{ id: '1', type: 'run.started' }]);
    expect((await pool.query('SELECT 1 FROM runs WHERE tenant_id=$1', [tenant])).rowCount).toBe(0);
    await expect(client.createExternalRun({ ...spec, workspace_ref: 'another' })).rejects.toMatchObject({
      code: 'external_id_conflict',
    });
    await expect(new Hexagon(base, 'invalid').externalRun(id)).rejects.toMatchObject({ status: 401 });
    expect((await other.listExternalRuns(spec)).runs).toHaveLength(0);
    expect((await other.createExternalRun(spec)).id).not.toBe(id);
    for (const op of [
      () => other.externalRun(id),
      () => other.appendExternalEvent(id, chunk),
      () => other.externalEvents(id),
      () => other.streamExternalRun(id).next(),
      () => other.cancelExternalRun(id),
      () => other.finishExternalRun(id, done),
    ]) {
      await expect(op()).rejects.toMatchObject({ status: 404 });
    }
    expect((await client.externalRun(id)).last_id).toBe('1');
  });

  it('binds interruption evidence to the observed run and cursor, including lost responses', async () => {
    const job = await client.track('shipping', randomUUID());
    await job.claim();
    await job.emit('write', 'agent.tool_call');
    const before = await job.recovery();
    const evidence = { stop_id: randomUUID(), receipt_id: randomUUID(), outcome: 'applied' as const };
    expect(before).toEqual({
      run_id: job.id, after: '3', last_type: 'agent.tool_call', state: 'running', resolution: null,
    });
    const another = await client.track('shipping', randomUUID());
    await expect(another.reconcile(before, evidence)).rejects.toThrow('invalid_checkpoint');
    await expect(job.reconcile(before, { ...evidence, stop_id: evidence.receipt_id }))
      .rejects.toThrow('invalid_evidence');
    const final = { source_id: 'agent/reconcile', state: 'failed' as const, expected_after: '3',
      data: { ...evidence, after: '3', reason: 'worker_interrupted' } };
    await expect(other.finishExternalRun(job.id, final)).rejects.toMatchObject({ status: 404 });
    for (const bad of [
      { ...final, state: 'completed' as const }, { ...final, expected_after: undefined },
      { ...final, data: { ...final.data, outcome: 'unknown' } },
      { ...final, data: { ...final.data, path: '/tmp/private' } },
    ]) {
      await expect(client.finishExternalRun(job.id, bad)).rejects.toMatchObject({ status: 400 });
    }
    await expect(client.appendExternalEvent(job.id, {
      ...chunk, source_id: final.source_id, data: final.data, expected_after: '3',
    })).rejects.toMatchObject({ status: 400 });
    await job.emit('response', 'agent.tool_result');
    await expect(job.reconcile(before, evidence)).rejects.toMatchObject({ code: 'event_order_conflict' });
    const current = await job.recovery();
    const writes = await Promise.all(Array.from({ length: 6 }, () => job.reconcile(current, evidence)));
    expect(writes.every((x) => x.id === '5' && x.type === 'run.failed')).toBe(true);
    await expect(job.reconcile(current, { ...evidence, outcome: 'not_applied' }))
      .rejects.toMatchObject({ code: 'event_source_conflict' });
    await expect(job.finish()).rejects.toMatchObject({ code: 'external_run_finished' });
    expect(await job.recovery()).toMatchObject({ state: 'failed', resolution: { ...evidence, after: '4' } });
    expect((await client.externalEvents(job.id)).events).toHaveLength(5);
  });

  it('a real finish racing reconciliation produces exactly one terminal event', async () => {
    const job = await client.track('shipping', randomUUID());
    await job.claim();
    const current = await job.recovery();
    const result = await Promise.allSettled([
      job.finish(),
      job.reconcile(current, { outcome: 'not_applied', receipt_id: randomUUID(), stop_id: randomUUID() }),
    ]);
    expect(result.filter(x => x.status === 'fulfilled')).toHaveLength(1);
    const last = await job.recovery();
    expect(last.after).toBe('3');
    expect(last.resolution?.outcome ?? null).toBe(last.state === 'completed' ? null : 'not_applied');
  });

  it('serializes writers, retries a lost acknowledgment and seals exactly one terminal row', async () => {
    const { id } = await client.createExternalRun(batch());
    const first = { ...chunk, expected_after: '1' };
    const a = await Promise.all(Array.from({ length: 5 }, () => client.appendExternalEvent(id, first)));
    expect(a.every((e) => e.id === '2')).toBe(true);
    await expect(client.appendExternalEvent(id, { ...first, data: { rows: 11 } })).rejects.toMatchObject({
      code: 'event_source_conflict',
    });
    const writers = await Promise.allSettled(
      ['a', 'b'].map((source_id) =>
        client.appendExternalEvent(id, { ...chunk, source_id, expected_after: '2' }),
      ),
    );
    expect(writers.filter((w) => w.status === 'fulfilled')).toHaveLength(1);
    expect(writers).toContainEqual(
      expect.objectContaining({
        status: 'rejected',
        reason: expect.objectContaining({ code: 'event_order_conflict' }),
      }),
    );
    const results = await Promise.allSettled([
      client.finishExternalRun(id, done),
      client.finishExternalRun(id, { ...done, source_id: 'failed', state: 'failed' }),
    ]);
    expect(results.filter((w) => w.status === 'fulfilled')).toHaveLength(1);
    const end = await client.externalRun(id);
    expect(end.last_id).toBe('4');
    expect(await client.appendExternalEvent(id, first)).toEqual(a[0]);
    await expect(client.appendExternalEvent(id, { ...chunk, source_id: 'late' })).rejects.toMatchObject({
      code: 'external_run_finished',
    });
    expect(await client.cancelExternalRun(id)).toEqual(end);
  });

  it('keeps cancellation pending until a producer receipt arrives', async () => {
    const { id } = await client.createExternalRun(batch());
    const stop = { source_id: 'stop', state: 'cancelled' as const, data: { stop_receipt: 'exit-1' } };
    await expect(client.finishExternalRun(id, stop)).rejects.toMatchObject({
      code: 'stop_confirmation_required',
    });
    await client.cancelExternalRun(id);
    expect(await client.cancelExternalRun(id)).toMatchObject({ state: 'cancelling', last_id: '2' });
    await expect(client.finishExternalRun(id, { ...stop, data: {} })).rejects.toMatchObject({ status: 409 });
    const receipt = await client.finishExternalRun(id, stop);
    expect(await client.finishExternalRun(id, stop)).toEqual(receipt);
    expect((await collect(client.streamExternalRun(id))).map((e) => e.type)).toEqual([
      'run.started',
      'run.cancelling',
      'run.cancelled',
      'stream.end',
    ]);
  });

  it('rejects fabricated lifecycle events, sensitive payloads and unusable cursors', async () => {
    const { id } = await client.createExternalRun(batch());
    for (const input of [
      { type: 'run.completed' },
      { type: 'stream.end' },
      { type: 'a\nb' },
      { expected_after: '?' },
      { data: { nested: [{ api_key: 'redacted' }] } },
    ]) {
      await expect(client.appendExternalEvent(id, { ...chunk, ...input })).rejects.toMatchObject({
        status: 400,
      });
    }
    await expect(
      client.appendExternalEvent(id, { ...chunk, data: { blob: 'x'.repeat(65536) } }),
    ).rejects.toMatchObject({ status: 413 });
    await expect(client.externalEvents(id, 'oops')).rejects.toMatchObject({ status: 400 });
    await expect(client.externalEvents(id, '2')).rejects.toMatchObject({ status: 409 });
    await expect(client.streamExternalRun(id, '9223372036854775808').next()).rejects.toMatchObject({
      status: 400,
    });
    await expect(client.streamExternalRun(id, '2').next()).rejects.toMatchObject({ code: 'cursor_ahead' });
    expect((await client.externalRun(id)).last_id).toBe('1');
    await client.finishExternalRun(id, done);
    const url = base + '/v1/external-runs/' + id + '/stream';
    const headers = { authorization: 'Bearer ' + token, 'last-event-id': '1' };
    expect(await (await fetch(url, { headers })).text()).toMatch(/^id: 2\n/);
    expect(await (await fetch(url + '?after=0', { headers })).text()).toMatch(/^id: 1\n/);
  });

  it('pages the full history before ending the stream', async () => {
    const { id } = await client.createExternalRun(batch());
    await pool.query(
      `INSERT INTO external_run_events (tenant_id,run_id,sequence,type,data)
      SELECT $1,$2,n,'chunk.read','{}' FROM generate_series(2,501) n`,
      [tenant, id],
    );
    await pool.query('UPDATE external_runs SET last_sequence=501 WHERE tenant_id=$1 AND id=$2', [tenant, id]);
    await client.finishExternalRun(id, done);
    expect((await client.externalEvents(id)).events.length).toBe(500);
    expect((await client.externalEvents(id, '500')).events.map((e) => e.id)).toEqual(['501', '502']);
    const rows = await collect(client.streamExternalRun(id));
    expect(rows).toHaveLength(503);
    expect(rows.at(-2)).toMatchObject({ id: '502', type: 'run.completed' });
    expect(rows.at(-1)).toEqual({ type: 'stream.end', data: { state: 'completed' } });
  });

  it('checks authorization again before exposing committed history', async () => {
    const key = randomUUID();
    await pool.query(
      "INSERT INTO api_keys(digest,tenant_id,label,role) VALUES ($1,$2,'temporary','application')",
      [tokenDigest(key), tenant],
    );
    const temporary = new Hexagon(base, key);
    const { id } = await temporary.createExternalRun(batch());
    await temporary.finishExternalRun(id, done);
    const rows: TimelineEvent[] = [];
    const store = {
      read: () => rows,
      append: (_: string, row: TimelineEvent) => {
        rows.push(row);
      },
    };
    await collect(temporary.followExternalRun(id, store));
    expect(rows).toHaveLength(2);
    await pool.query('UPDATE api_keys SET revoked_at=now() WHERE digest=$1 AND tenant_id=$2', [
      tokenDigest(key),
      tenant,
    ]);
    await expect(temporary.followExternalRun(id, store).next()).rejects.toMatchObject({ status: 401 });
    await expect(other.followExternalRun(id, store).next()).rejects.toMatchObject({ status: 404 });
  });

  it('continues writing without readers and switches replay to live delivery', async () => {
    const { id } = await client.createExternalRun(batch());
    const observer = client.streamExternalRun(id);
    expect((await observer.next()).value).toMatchObject({ id: '1' });
    await observer.return(undefined);
    const offline = await client.appendExternalEvent(id, chunk);
    expect((await client.externalRun(id)).state).toBe('running');
    const reconnected = client.streamExternalRun(id, '1');
    expect((await reconnected.next()).value).toMatchObject({ id: offline.id });
    const live = reconnected.next();
    await client.appendExternalEvent(id, { ...chunk, source_id: 'chunk-2' });
    expect((await live).value).toMatchObject({ id: '3' });
    await client.finishExternalRun(id, done);
    expect((await collect(reconnected)).map((row) => row.type)).toEqual(['run.completed', 'stream.end']);
  });

  it('recovers from a socket reset and never retries a failed store write', async () => {
    const { id } = await client.createExternalRun(batch());
    const saved: TimelineEvent[] = [];
    const store = {
      read: () => saved,
      append: (_: string, e: TimelineEvent) => {
        saved.push(e);
      },
    };
    let connection: import('node:net').Socket | undefined;
    app.server.once('request', (req) => {
      connection = req.socket;
    });
    const stream = client.followExternalRun(id, store);
    expect((await stream.next()).value).toMatchObject({ id: '1' });
    connection!.destroy();
    await client.appendExternalEvent(id, chunk);
    await client.finishExternalRun(id, done);
    expect((await collect(stream)).map((e) => e.id)).toEqual(['2', '3']);
    expect(saved.map((e) => e.id)).toEqual(['1', '2', '3']);
    expect(await collect(client.followExternalRun(id, store))).toEqual(saved);
    await expect(
      collect(client.followExternalRun(id, { ...store, read: () => saved.slice(1) })),
    ).rejects.toThrow('Invalid external timeline');
    let attempts = 0;
    await expect(
      collect(
        client.followExternalRun(id, {
          read: () => [],
          append: () => {
            attempts++;
            throw new TypeError('disk full');
          },
        }),
      ),
    ).rejects.toThrow('disk full');
    expect(attempts).toBe(1);
    const controller = new AbortController();
    controller.abort();
    await expect(
      client.followExternalRun(id, store, { signal: controller.signal }).next(),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
