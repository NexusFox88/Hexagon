import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { tokenDigest } from '../../modules/credentials/api-auth.ts';
import { createServer } from '../../apps/control-plane/server.ts';
import { openDatabase } from '../../modules/storage/database.ts';
import { migrate } from '../../modules/storage/migrate.ts';
import { Hexagon } from '../../sdk/typescript/index.ts';
import { observe, seats } from '../../examples/integrations/orca/observe.mjs';

const pool = openDatabase(process.env.TEST_DATABASE_URL!);
const app = createServer(pool);
const tenant = randomUUID(),
  token = randomUUID();
try {
  await migrate(pool);
  await pool.query('INSERT INTO tenants(id,name) VALUES ($1,$1)', [tenant]);
  await pool.query(
    "INSERT INTO api_keys(digest,tenant_id,label,role) VALUES ($1,$2,'observer','application')",
    [tokenDigest(token), tenant],
  );
  const client = new Hexagon(await app.listen({ host: '127.0.0.1', port: 0 }), token);
  const job = await client.track('host-observer', randomUUID());
  const [before, after] = process.argv.slice(2).map((file) => JSON.parse(readFileSync(file, 'utf8')));
  const first = seats(before),
    second = seats(after);
  assert.equal(first.length, 2);
  assert.equal(new Set(first.map((s) => s.key)).size, 2);
  assert.ok(first.every((s) => s.state === 'observed_live'));
  assert.equal(second.length, 2);
  assert.ok(second.every((s) => s.key && s.generation));
  await observe(client, job, before, 1);
  const reopened = await client.tracked(job.id);
  await observe(client, reopened, after, 3);
  assert.equal((await observe(client, reopened, before, 2)).updated, false);
  const events = (await client.externalEvents(job.id)).events;
  assert.equal(events.length, 3);
  assert.deepEqual(events.at(-1)?.data.seats, second);
  assert.doesNotMatch(JSON.stringify(events), /worker-|worktreePath|preview|repair/);
  const original = before.result.terminals[0];
  const newer = { ...original, incarnationId: randomUUID(), pid: 1234 };
  const project = (terminal) => seats({ ok: true, result: { terminals: [terminal] } })[0];
  const reused = project({ ...original, pid: 1234 });
  assert.equal(project(newer).key, reused.key);
  assert.notEqual(project(newer).generation, reused.generation);
  for (const patch of [
    { incarnationId: null },
    { executionHostId: null },
    { orphaned: true },
    { connected: false },
  ]) {
    assert.equal(project({ ...newer, ...patch }).state, 'unknown');
  }
  await assert.rejects(
    observe(client, reopened, { ok: true, result: { terminals: [newer, original] } }, 4),
    /ambiguous/,
  );
  await reopened.finish();
  console.log(
    'Two distinct seats before and after a real restart. Stale observation rejected. No terminal text exported.',
  );
} finally {
  await app.close();
  await pool.end();
}
