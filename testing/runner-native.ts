import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { tokenDigest } from '../modules/credentials/api-auth.js';
import { openDatabase } from '../modules/storage/database.js';
import { migrate } from '../modules/storage/migrate.js';
import { createServer } from '../apps/control-plane/server.js';
const { Hexagon } = (await import(
  process.env.HEXAGON_TEST_TS_MODULE || '../sdk/typescript/index.js'
)) as typeof import('../sdk/typescript/index.js');

if (!process.env.TEST_DATABASE_URL || !process.env.HEXAGON_DEVPILOT_FIXTURE)
  throw Error('Use a private test database and the pinned upstream fixture directory');
const schema = 'native_' + randomUUID().replaceAll('-', '');
const url = new URL(process.env.TEST_DATABASE_URL);
const admin = openDatabase(url.toString());
url.searchParams.set('options', '-c search_path=' + schema);
const db = openDatabase(url.toString()),
  app = createServer(db);
try {
  await admin.query('CREATE SCHEMA ' + schema);
  await migrate(db);
  const tenant = randomUUID(),
    token = randomUUID();
  await db.query('INSERT INTO tenants(id,name) VALUES($1,$1)', [tenant]);
  await db.query("INSERT INTO api_keys(digest,tenant_id,label) VALUES($1,$2,'native')", [
    tokenDigest(token),
    tenant,
  ]);
  if (process.env.HEXAGON_RUNNER_BROWSER) {
    // The packaged Console serves this same module from its immutable release directory.
    const vendor = createRequire(import.meta.url).resolve('marked');
    app.get('/console/vendor/marked.js', async (_request, reply) =>
      reply.type('text/javascript').send(await readFile(vendor)),
    );
  }
  const base = await app.listen({ host: '127.0.0.1', port: 0 });
  const client = new Hexagon(base, token);
  const { code: invite } = await client.inviteRunner('shop');
  const python = process.env.HEXAGON_PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');
  const child = spawn(python, ['testing/runner-native.py'], {
    env: {
      ...process.env,
      PYTHONPATH: process.env.HEXAGON_TEST_PYTHON_PATH || resolve('sdk/python'),
      PYTHONOPTIMIZE: '',
      PYTHONDONTWRITEBYTECODE: '1',
      NO_PROXY: '127.0.0.1',
      no_proxy: '127.0.0.1',
    },
    stdio: ['pipe', 'inherit', 'inherit'],
    timeout: 120000,
  });
  const closed = once(child, 'close');
  child.stdin.end(JSON.stringify({ base, token, invite }));
  assert.equal((await closed)[0], 0);
  const devices = (await client.listRunners()).runners;
  assert.equal(devices.length, 2);
  assert(devices.every((device) => device.status === 'revoked'));
  const shop = devices.find((device) => device.workspace_ref === 'shop')!;
  const deliveries = await client.listExternalRuns({ workspace_ref: 'delivery-shop' });
  assert.equal(deliveries.runs.length, 8);
  for (const r of deliveries.runs) {
    const { actions } = await client.runnerActions(r.id);
    assert(actions.every((a) => a.delivery));
    const end = actions.at(-1)!;
    if (end.operation === 'push') {
      assert(end.receipt?.commit);
      const commit = actions.at(-2)!;
      const replay = await client.deliverAction(r.id, commit.action_id, 'push', commit.approval!);
      assert('action_id' in replay && replay.action_id === end.action_id);
    }
  }
  console.log('PASS TypeScript delivery receipts and replay across eight Git scenarios');
  assert.equal(devices[0]?.status, 'revoked');
  const runs = await client.listExternalRuns({ workspace_ref: 'shop' });
  assert.deepEqual(runs.runs.map((r) => r.state).sort(), [
    'cancelled',
    'completed',
    'completed',
    'failed',
    'failed',
    'failed',
    'failed',
  ]);
  for (const run of runs.runs) {
    const a = (await client.runnerActions(run.id)).actions[0]!;
    assert.equal(a.runner_id, shop.id);
    assert.equal(
      (await client.dispatchAction(run.id, { action_id: a.action_id, task: a.task, runner_id: a.runner_id }))
        .state,
      a.state,
    );
  }
  console.log('PASS TypeScript cross-check of all seven Python runs');
  const { agentJourney } = await import('./runner-agent.js');
  await agentJourney(client, python);
  if (process.env.HEXAGON_RUNNER_BROWSER) {
    const browserModule = './runner-console.mjs';
    const { exercise } = await import(browserModule);
    await exercise({ base, token, python, client });
  }
} finally {
  await app.close();
  await db.end();
  await admin.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
  await admin.end();
}
