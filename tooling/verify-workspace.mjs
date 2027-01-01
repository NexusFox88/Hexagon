// Exercise the source quickstart as a new, unprivileged user. No provider calls.
import { strict as assert } from 'node:assert';
import { execFile } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { exists, load } from './boxlite-postgres.mjs';

const home = await mkdtemp('/tmp/hexagon-trial-');
const data = join(home, '.hexagon/sdk-workspace');
const discovery = join(home, '.hexagon/local.json');
const service = join(data, 'service.pid');
const pg = join(data, 'postgres/postmaster.pid');
const env = {
  PATH: process.env.PATH, HOME: home, HEXAGON_TELEMETRY: '0',
  DATABASE_URL: 'postgres://unused@127.0.0.1:1/unused',
};
const run = promisify(execFile);
async function cli(args = [], extra = {}) {
  const { stdout } = await run('npm', ['run', '--silent', 'workspace', '--', ...args], {
    env: { ...env, ...extra }, timeout: 240000,
  });
  return stdout.trim();
}
function checkExamples(output) {
  assert.match(output, /export HEXAGON_DATA_DIR="\$HOME\/\.hexagon\/sdk-workspace"/);
  assert.deepEqual(output.split('\n').map(line => line.trim()).filter(line => line.startsWith('https://')), [
    'https://docs.hexagon.autos/en/build/existing-worker',
    'https://docs.hexagon.autos/en/start/first-session#e2b',
  ]);
  assert.match(output, /No sandbox or model key needed/);
  assert.match(output, /E2B.*Messages.*may charge/);
  assert.match(output, /confirm deletion.*\n.*npm run workspace -- stop/);
}
async function status() {
  const state = JSON.parse(await cli(['status']));
  assert.equal(state.api, 'ready');
  assert.equal(state.database, 'ready');
  assert.equal(state.credentials.state, 'ready');
  assert.equal(state.process_id, Number(await readFile(service, 'utf8')));
  return state.process_id;
}
let connections = 0;
const busy = createServer((socket) => { connections++; socket.destroy(); });
try {
  await assert.rejects(cli(['quickstart']), /workspace_command/);
  await assert.rejects(cli([], { HEXAGON_DATA_DIR: home }), /workspace_override/);
  assert.match(await cli(['status']), /stopped/);
  assert.equal(await exists(pg), false);
  const first = await cli();
  checkExamples(first);
  const pid = await status();
  const descriptor = await load(discovery);
  assert.equal(descriptor.data_directory, data);
  assert.equal((await fetch(descriptor.base_url + '/console/')).status, 200);
  assert.match(await readFile(join(data, 'postgres/postgresql.auto.conf'), 'utf8'), /^listen_addresses = ''$/m);
  for (const path of [data, discovery, join(data, 'owner.json'), join(data, 'postgres.json')])
    assert.equal((await stat(path)).mode & 0o077, 0);
  const owner = await readFile(join(data, 'owner.json'));
  const reused = await cli();
  assert.match(reused, /Reusing/);
  checkExamples(reused);
  assert.equal(await status(), pid);

  await rename(service, service + '.saved');
  try {
    await assert.rejects(cli(['stop']), /workspace_unreachable/);
    assert.equal(await exists(pg), true);
  } finally {
    await rename(service + '.saved', service);
  }
  assert.equal(await status(), pid);
  await cli(['stop']);
  assert.equal(await exists(pg), false);
  const previous = Number(new URL(descriptor.base_url).port);
  await new Promise((resolve, reject) => {
    busy.once('error', reject);
    busy.listen(previous, '127.0.0.1', resolve);
  });
  const other = JSON.stringify({ ...descriptor, data_directory: join(home, 'other') });
  await writeFile(discovery, other);
  const again = await cli([], { HEXAGON_DATA_DIR: data, HTTPS_PROXY: 'http://127.0.0.1:1' });
  checkExamples(again);
  assert.doesNotMatch(again, /Installing PostgreSQL/);
  await status();
  assert.notEqual((await load(join(data, 'connection.json'))).base_url, descriptor.base_url);
  assert.equal(await readFile(discovery, 'utf8'), other);
  assert.ok(owner.equals(await readFile(join(data, 'owner.json'))));
  assert.equal(connections, 0);
  await cli(['stop']);
  assert.match(await cli(['stop']), /stopped/);
  assert.equal(await exists(pg), false);
  console.log('Workspace verified. Private startup, reuse, missing PID, occupied port, discovery, restart and shutdown passed.');
} finally {
  if (busy.listening) busy.close();
  if (await exists(pg) || await exists(service)) await cli(['stop']);
  if (await exists(service)) {
    const pid = Number(await readFile(service, 'utf8'));
    assert.ok(Number.isSafeInteger(pid) && pid > 1);
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  }
  assert.equal(await exists(pg), false);
  await rm(home, { recursive: true, force: true });
}
