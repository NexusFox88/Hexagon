import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
const [cli, dir, server, adapter] = process.argv.slice(2).map((x) => resolve(x));
const home = mkdtempSync(join(tmpdir(), 'hexagon-acp-'));
const binding = join(dir, 'check.mjs');
const socket = createServer();
socket.listen(0, '127.0.0.1');
await once(socket, 'listening');
const { port } = socket.address();
socket.close();
const env = {
  HOME: home,
  PATH: process.env.PATH,
  USER: process.env.USER,
  CI: '1',
  PASEO_TELEMETRY_DISABLED: '1',
  PASEO_HOME: home,
};
const command = [
  process.execPath,
  resolve('examples/integrations/paseo/acp.mjs'),
  binding,
  join(home, 'acp.db'),
];
writeFileSync(
  join(home, 'config.json'),
  JSON.stringify({
    version: 1,
    daemon: { listen: '127.0.0.1:' + port, relay: { enabled: false } },
    agents: { providers: { hexagon: { extends: 'acp', label: 'Hexagon', command } } },
  }),
);
const call = (...args) =>
  execFileSync(cli, args, {
    env,
    cwd: home,
    timeout: 30000,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
const json = (...args) => {
  const out = call(...args, '--json');
  return JSON.parse(out.slice(out.indexOf('{')));
};
const receipts = () => readdirSync(dir).filter((x) => /^[a-f0-9-]{36}\.json$/.test(x)).length;
const before = receipts();
const start = () => call('daemon', 'start', '--timeout', '20');
const stop = () => call('daemon', 'stop');
try {
  start();
  const { agentId } = json('run', '--provider', 'hexagon', '--cwd', home, '--no-wait', 'check');
  assert.ok(agentId);
  const observer = spawn(cli, ['logs', agentId, '--json', '--follow'], {
    env,
    cwd: home,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  try {
    const first = await Promise.race([once(observer.stdout, 'data'), wait(5000, null, { ref: false })]);
    assert.ok(first);
  } finally {
    observer.kill('SIGTERM');
  }
  const log = () => json('logs', agentId).items;
  for (let i = 0; i < 20 && !log().some((m) => m.type === 'assistant_message'); i++) await wait(250);
  const prior = log();
  assert.ok(prior[0].messageId);
  assert.equal(prior.at(-1).text, 'Check status: applied.');
  assert.equal(receipts(), before + 1);
  stop();
  start();
  assert.deepEqual(
    log().map((m) => m.messageId),
    prior.map((m) => m.messageId),
  );
  for (const verb of ['status', 'check']) assert.equal(json('send', agentId, verb).status, 'completed');
  assert.equal(log().filter((m) => m.text === 'Check status: applied.').length, 3);
  process.env.PAPERCLIP_HOME = home;
  process.env.HEXAGON_PAPERCLIP_BINDING = binding;
  const { loadExternalAdapterPackage } = await import(join(server, 'dist/adapters/plugin-loader.js'));
  const plugin = await loadExternalAdapterPackage('paperclip-adapter-hexagon', adapter);
  const { company, agent, task } = JSON.parse(readFileSync(join(dir, 'task.json')));
  const wake = await plugin.execute({
    agent: { companyId: company, id: agent },
    runId: crypto.randomUUID(),
    context: { issueId: task },
  });
  assert.equal(wake.exitCode, 0);
  assert.equal(receipts(), before + 1);
  console.log('Paseo original conversation resumed. Paperclip observed the same syntax check. One report.');
} finally {
  stop();
}
