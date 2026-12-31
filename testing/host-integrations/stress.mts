import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { createServer } from '../../apps/control-plane/server.ts';
import { migrate } from '../../modules/storage/migrate.ts';
import { openDatabase } from '../../modules/storage/database.ts';
import { tokenDigest } from '../../modules/credentials/api-auth.ts';
import { Hexagon } from '../../sdk/typescript/index.ts';

const pool = openDatabase(process.env.TEST_DATABASE_URL!);
const app = createServer(pool);
const tenant = randomUUID(),
  token = randomUUID();
try {
  await migrate(pool);
  await pool.query('INSERT INTO tenants(id,name) VALUES ($1,$1)', [tenant]);
  await pool.query("INSERT INTO api_keys(digest,tenant_id,label,role) VALUES ($1,$2,'stress','owner')", [
    tokenDigest(token),
    tenant,
  ]);
  const url = await app.listen({ host: '127.0.0.1', port: 0 });
  const client = new Hexagon(url, token);
  const workspace = randomUUID();
  let writes = 0;
  for (let i = 0; i < 100; i++) {
    const parent = await client.track('parent', randomUUID(), { workspace });
    const child = await client.track('child', randomUUID(), { workspace });
    await child.finish();
    const pair = await Promise.all([parent.receive(child.id), parent.receive(child.id)]);
    assert.equal(pair.filter((x) => x.received).length, 1);
    const item = parent.operation(pair[0].operation.operation_id);
    const op = parent.operation('review');
    const pending = await op.request('branch1');
    const approved = await Promise.allSettled([op.decide(pending, true), op.decide(pending, true)]);
    assert.equal(approved.filter((x) => x.status === 'fulfilled').length, 1);
    for (const target of [item, op]) {
      const snapshot = (await target.read())!;
      const grants = await Promise.allSettled([target.claim(snapshot), target.claim(snapshot)]);
      assert.equal(grants.filter((x) => x.status === 'fulfilled').length, 1);
      const grant = (await target.read())!;
      const actions = grants.filter((x) => x.status === 'fulfilled');
      for (const _ of actions) writes++;
      const proof = { outcome: 'applied' as const, receipt_id: randomUUID(), stop_id: randomUUID() };
      const replies = await Promise.all([target.resolve(grant, proof), target.resolve(grant, proof)]);
      assert.deepEqual(replies[0], replies[1]);
    }
    await parent.finish();
    const events = (await client.externalEvents(parent.id)).events;
    assert.equal(events.filter((e) => e.type === 'operation.applied').length, 2);
  }
  assert.equal(writes, 200);
  console.log(
    '100 races each: decision, notification, consumption, execution, duplicate reconciliation; 200 granted callbacks',
  );
  const job = await client.track('history', randomUUID());
  await pool.query(
    `INSERT INTO external_run_events(tenant_id,run_id,sequence,type,data)
    SELECT $1,$2,g,'test.step','{}'::jsonb FROM generate_series(2,100001) g`,
    [tenant, job.id],
  );
  await pool.query('UPDATE external_runs SET last_sequence=100001 WHERE tenant_id=$1 AND id=$2', [
    tenant,
    job.id,
  ]);
  const observe = async () => {
    let after = '1',
      pages = 0,
      first = 0,
      peak = 0,
      reopens = 0;
    const begin = performance.now();
    let observer = client;
    while (after !== '100001') {
      if (pages % 2 === 0) {
        observer = new Hexagon(url, token);
        reopens++;
      }
      const { events } = await observer.externalEvents(job.id, after);
      if (!pages) first = performance.now() - begin;
      pages++;
      assert.ok(events.length > 0);
      for (const event of events) {
        assert.equal(event.id, String(Number(after) + 1));
        after = event.id;
      }
      peak = Math.max(peak, process.memoryUsage().rss);
    }
    assert.equal(pages, 200);
    return {
      pages,
      after,
      reopens,
      firstMs: Math.round(first),
      elapsedMs: Math.round(performance.now() - begin),
      peakMiB: Math.ceil(peak / 1048576),
    };
  };
  console.log(JSON.stringify(await Promise.all([observe(), observe()])));
  const streamObserver = async () => {
    let after = '1',
      total = 0,
      first = 0;
    const start = performance.now();
    for (let i = 0; i < 100; i++) {
      const transport = new AbortController();
      const reader = client.streamExternalRun(job.id, after, transport.signal);
      try {
        for (let n = 0; n < 1000; n++) {
          const { value, done } = await reader.next();
          if (done || !value?.id) throw new Error('stream_gap');
          if (!total) first = performance.now() - start;
          assert.equal(value.id, String(BigInt(after) + 1n));
          total++;
          after = value.id;
        }
      } finally {
        transport.abort();
        await reader.return(undefined);
      }
    }
    assert.equal(after, '100001');
    assert.equal((await client.externalRun(job.id)).state, 'running');
    return {
      total,
      aborts: 100,
      firstMs: Math.round(first),
      elapsedMs: Math.round(performance.now() - start),
    };
  };
  console.log('HTTP streams', JSON.stringify(await Promise.all([streamObserver(), streamObserver()])));
} finally {
  await app.close();
  await pool.end();
}
