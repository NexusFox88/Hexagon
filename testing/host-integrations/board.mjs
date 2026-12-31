// Run only against the separate, disposable Paperclip database in the host CI job.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { resolve } from 'node:path';

const dbUrl = new URL(process.env.BOARD_TEST_DATABASE_URL);
assert.equal(dbUrl.hostname, '127.0.0.1');
assert.equal(dbUrl.pathname, '/paperclip_test');
const origin = 'http://127.0.0.1:43681';
const work = resolve(process.argv[2]);
const bind = resolve(work, 'fixture.mjs');
const home = mkdtempSync(resolve(work, 'board-'));
const { createServer } = await import('node:net');
const probe = createServer();
const ready = once(probe, 'listening');
probe.listen(43681, '127.0.0.1');
await ready;
await new Promise((resolve) => probe.close(resolve));
const server = spawn(
  process.execPath,
  [
    '--input-type=module',
    '-e',
    "import {startServer} from './node_modules/@paperclipai/server/dist/index.js'; await startServer()",
  ],
  {
    cwd: resolve(work, '..'),
    stdio: 'ignore',
    env: {
      PATH: process.env.PATH,
      HOME: home,
      PAPERCLIP_HOME: home,
      NODE_ENV: 'production',
      PORT: '43681',
      HOST: '127.0.0.1',
      PAPERCLIP_AGENT_JWT_SECRET: randomUUID() + randomUUID(),
      PAPERCLIP_DEPLOYMENT_MODE: 'local_trusted',
      PAPERCLIP_OFFLINE: 'true',
      PAPERCLIP_DB_BACKUP_ENABLED: 'false',
      PAPERCLIP_TELEMETRY_ENABLED: 'false',
      OTEL_SDK_DISABLED: 'true',
      DO_NOT_TRACK: '1',
      HEARTBEAT_SCHEDULER_ENABLED: 'true',
      HEARTBEAT_SCHEDULER_INTERVAL_MS: '10000',
      DATABASE_URL: process.env.BOARD_TEST_DATABASE_URL,
      HEXAGON_PAPERCLIP_BINDING: bind,
      HEXAGON_PAPERCLIP_REVIEW_ORIGIN: origin,
    },
  },
);
async function api(path, body, method = body ? 'POST' : 'GET') {
  const r = await fetch(origin + '/api/' + path, {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw Error(method + ' ' + path.split('/')[0] + ' returned ' + r.status);
  return r.json();
}
async function until(title, read) {
  for (let i = 0; i < 150; i++) {
    assert.equal(server.exitCode, null, 'Paperclip exited');
    if (await read()) return;
    await delay(500);
  }
  throw Error('Timed out waiting for ' + title);
}
try {
  await until('startup', () =>
    api('health').then(
      (h) => h.status === 'ok',
      () => false,
    ),
  );
  const installed = await api('adapters/install', {
    packageName: resolve(process.argv[3]),
    isLocalPath: true,
  });
  assert.equal(installed.type, 'hexagon');
  const { id: company } = await api('companies', { name: 'Checkout' });
  const base = 'companies/' + company;
  await api(base, { requireBoardApprovalForNewAgents: false }, 'PATCH');
  const { id: agent } = await api(base + '/agents', {
    name: 'Order checks',
    role: 'engineer',
    adapterType: 'hexagon',
    adapterConfig: {},
    runtimeConfig: { heartbeat: { enabled: false, wakeOnDemand: true } },
  });
  await until('agent verification', async () => (await api('agents/' + agent)).lifecycleState === 'ready');
  const { id: task, createdByUserId: reviewerUserId } = await api(base + '/issues', {
    title: 'Check delivery boundaries',
    status: 'backlog',
  });
  assert(reviewerUserId);
  const assignment = { company, agent, task, round: 'delivery', reviewerUserId };
  writeFileSync(resolve(work, 'task.json'), JSON.stringify(assignment));
  const path = 'issues/' + task;
  await api(path, { status: 'todo', assigneeAgentId: agent }, 'PATCH');
  await until('handoff', async () => {
    const i = await api(path);
    if (i.status !== 'in_review') return false;
    assert.equal(i.assigneeUserId, reviewerUserId);
    assert.equal(i.assigneeAgentId, null);
    return true;
  });
  await until('terminal heartbeat', async () => {
    const runs = await api(base + '/heartbeat-runs?agentId=' + agent);
    assert(!runs.some((r) => r.status === 'failed'), runs.find((r) => r.status === 'failed')?.errorCode);
    return runs.some((r) => r.status === 'succeeded');
  });
  const { default: binding } = await import(bind);
  const { job } = await binding(assignment);
  const op = await job.operation('delivery').read();
  assert.equal(op.state, 'applied');
  const db = new DatabaseSync(resolve(work, 'destination.db'), { readOnly: true });
  const rows = db.prepare('SELECT receipt FROM checks WHERE task=?').all(task);
  db.close();
  assert.deepEqual(
    rows.map((r) => r.receipt),
    [op.receipt_id],
  );
  const history = await api(path + '/activity');
  assert.equal(
    history.filter((r) => r.action === 'issue.updated' && r.details?.status === 'in_review').length,
    1,
  );
  await api(path, { status: 'done' }, 'PATCH');
  assert.equal((await api(path)).status, 'done');
  await job.finish();
  await api('agents/' + agent + '/pause', {});
  assert((await api('adapters/hexagon', undefined, 'DELETE')).removed);
  console.log(
    'Paperclip board: installed, assigned, scheduled, one effect, named reviewer, done, uninstalled.',
  );
} finally {
  if (server.exitCode === null && server.signalCode === null) {
    const closed = once(server, 'exit');
    server.kill('SIGTERM');
    const kill = setTimeout(() => server.kill('SIGKILL'), 5000);
    await closed;
    clearTimeout(kill);
  }
}
