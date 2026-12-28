/** Real local VM integration. No model, provider credentials or default BoxLite home. */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { BoxLiteConnector } from '../integrations/sandboxes/boxlite.js';
import { RuntimeClient } from '../modules/sandboxes/runtime-client.js';

const reconnect = process.argv[2] === 'reattach';
const data = reconnect ? process.env.HEXAGON_DATA_DIR! : resolve('.local/boxlite-native', randomUUID());
process.env.HEXAGON_DATA_DIR = data;
process.env.BOXLITE_REST_URL = 'https://example.invalid';
process.umask(0o077);
await mkdir(data, { recursive: true, mode: 0o700 });
const journal = join(data, 'probe.json');
const scope = { tenant: 'probe', session: 'owner' };
const connector = new BoxLiteConnector({}, '', scope);
if (!reconnect) {
  console.log('Private recovery directory:', data);
  const operation = randomUUID();
  const token = randomBytes(32).toString('hex');
  const child = spawnSync(process.execPath, ['--import', 'tsx', process.argv[1]!, 'reattach'], {
    env: { ...process.env, HEXAGON_PROBE_OPERATION: operation },
    stdio: 'inherit',
    timeout: 120000,
  });
  let id: string | undefined;
  try {
    const matches = await connector.findByOperation(operation);
    id = matches[0]?.id;
    assert.equal(child.status, 0);
    assert.equal(matches.length, 1);
    assert(id);
    assert.equal(JSON.parse(await readFile(journal, 'utf8')).id, id);
    assert.equal((await connector.inspect(id))?.state, 'running');
    for (const other of [
      { ...scope, tenant: 'foreign' },
      { ...scope, session: 'foreign' },
    ]) {
      const foreign = new BoxLiteConnector({}, '', other);
      assert.deepEqual(await foreign.findByOperation(operation), []);
      await assert.rejects(foreign.destroy(id), { code: 'sandbox_not_found' });
    }
    assert.equal((await connector.execute(id, 'exit 7')).exit_code, 7);
    for (const bytes of [Buffer.alloc(0), randomBytes(131073)]) {
      const path = '/tmp/a file.bin';
      await connector.write(id, path, bytes);
      assert((await connector.read(id, path)).equals(bytes));
    }
    await connector.execute(id, "ln -s '/tmp/a file.bin' /tmp/alias");
    for (const path of ['/tmp/alias', '/tmp/../etc/passwd', 'relative']) {
      await assert.rejects(connector.read(id, path));
      await assert.rejects(connector.write(id, path, Buffer.from('x')));
    }
    const client = new RuntimeClient(connector, id, token);
    await client.bootstrap();
    const tunnel = await connector.preview(id, 8765);
    try {
      assert.equal(new URL(tunnel.url).hostname, '127.0.0.1');
      const r = await fetch(tunnel.url + '/_hexagon/health', {
        headers: { authorization: 'Bearer incorrect' },
        signal: AbortSignal.timeout(5000),
      });
      assert.equal(r.status, 401);
      await r.body?.cancel();
    } finally {
      tunnel.release();
    }
    assert.equal((await client.request('GET', '/health')).state, 'ready');
    // Interrupt only this disposable VM's idle Runtime, before any Run has started.
    const interrupted = await connector.execute(id, `python3 - <<'PY'
import os, signal, time
from pathlib import Path
servers = [p for p in Path('/proc').glob('[0-9]*/cmdline') if
           p.exists() and p.read_bytes().split(b'\\0')[1:2] == [b'/tmp/hexagon-runtime/launch.py']]
assert len(servers) == 1
os.kill(int(servers[0].parent.name), signal.SIGKILL)
time.sleep(0.3)
PY`);
    assert.equal(interrupted.exit_code, 0);
    await assert.rejects(client.request('GET', '/health'));
    await client.reconcileStart();
    await client.reconcileStart();
    assert.equal((await client.request('GET', '/health')).state, 'ready');
    assert.equal((await connector.read(id, '/tmp/a file.bin')).length, 131073);
    assert.equal((await connector.findByOperation(operation)).length, 1);
    console.log('Recovered an interrupted idle Runtime in the original VM.');
  } finally {
    if (id) {
      await connector.destroy(id);
      assert.equal(await connector.inspect(id), null);
      await connector.destroy(id);
    }
    assert.deepEqual(await connector.findByOperation(operation), []);
    assert.deepEqual(await readdir(join(data, 'boxlite/boxes')), []);
  }
  console.log('Verified detached recovery, scoped ownership, binary files, Runtime authentication and cleanup.');
} else {
  await connector.preflight();
  const operation = process.env.HEXAGON_PROBE_OPERATION!;
  const request = {
    session_id: scope.session,
    operation_id: operation,
    timeout_seconds: 120,
    network: { mode: 'unrestricted' as const, allowed_hosts: [] },
  };
  await connector.create({
    ...request,
    record: async (id) => writeFile(journal, JSON.stringify({ operation, id }), { mode: 0o600, flag: 'wx' }),
  });
  await assert.rejects(connector.create(request));
}
