/** Verify two independent, billable SDK runs against a disposable quickstart workspace. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { Hexagon } from '../sdk/typescript/dist/index.js';

if (!process.argv.includes('--allow-two-model-runs') || !process.env.HEXAGON_DATA_DIR)
  throw Error(
    'Set HEXAGON_DATA_DIR to a disposable running quickstart workspace and pass --allow-two-model-runs. The guest receives the model key.',
  );
process.umask(0o077);
const data = resolve(process.env.HEXAGON_DATA_DIR);
const journal = JSON.parse(await readFile(join(data, 'first-task.json'), 'utf8'));
assert.equal(journal.phase, 'complete');
const api = await Hexagon.local({ dataDirectory: data });
const { connections } = await api.listConnections();
const sandbox = connections.find((c) => c.id === journal.sandbox);
assert.equal(sandbox?.provider, 'boxlite');
assert.equal(sandbox.has_credential, false);
const root = resolve('.local/boxlite-sdk', randomUUID());
await mkdir(root, { recursive: true, mode: 0o700 });
console.log('Private evidence:', root);
const definition = {
  sandbox_connection_id: sandbox.id,
  model_connection_id: journal.model,
  harness: { id: 'pi', version: '1.5.2' },
};
await assert.rejects(api.preflightSession({ ...definition, credential_mode: 'provider_native' }), {
  code: 'native_credential_isolation_unsupported',
});
assert((await api.preflightSession({ ...definition, credential_mode: 'sandbox' })).ready);
const seen = new Set();
for (const language of ['python', 'typescript']) {
  const folder = join(root, language);
  const python = language === 'python';
  const env = {
    HOME: process.env.HOME,
    PATH: process.env.PATH,
    PYTHONPATH: resolve('sdk/python'),
    HEXAGON_DATA_DIR: data,
    HEXAGON_EXAMPLE_JOURNAL_DIR: folder,
    HEXAGON_EXAMPLE_SANDBOX_ID: sandbox.id,
    HEXAGON_EXAMPLE_MODEL_ID: journal.model,
    HEXAGON_EXAMPLE_ALLOW_GUEST_MODEL_KEY: '1',
  };
  const rc = await new Promise((done, fail) => {
    const child = spawn(
      python ? 'python3' : process.execPath,
      python
        ? ['examples/documentation/first-session.py']
        : ['--import', 'tsx', 'examples/documentation/first-session.ts'],
      { env, stdio: 'ignore' },
    );
    child.once('error', fail);
    child.once('close', done);
  });
  const job = JSON.parse(await readFile(join(folder, 'journal.json'), 'utf8'));
  if (rc) console.error('SDK failure', { language, rc, sessionCreated:!!job.session, runCreated:!!job.run,
    reconnected:!!job.cursor_after_reconnect, hasOutput:!!job.output, artifacts:job.artifacts?.length });
  assert.equal(rc, 0, 'Inspect the private SDK journal. Reconcile the original Run before retrying.');
  assert.equal(job.phase, 'closed_and_retention_checked');
  assert(!seen.has(job.run));
  seen.add(job.run);
  const { events } = await api.request('GET', '/runs/' + encodeURIComponent(job.run) + '/events');
  assert(events.length >= 9);
  const snapshot = events.slice(0, 6);
  const persisted = join(folder, 'observer.json');
  await writeFile(persisted, JSON.stringify({ events: snapshot, after: snapshot.at(-1).id }), {
    flag: 'wx',
    mode: 0o600,
  });
  const saved = JSON.parse(await readFile(persisted, 'utf8'));
  const tail = await api.events(job.run, saved.after);
  assert.deepEqual(saved.events.concat(tail.events), events);
  assert.equal(new Set(events.map((e) => e.id)).size, events.length);
  const skipped = await api.events(job.run, events[7].id);
  assert.equal(saved.events.length + skipped.events.length, events.length - 2);
  assert.equal((await api.submit(job.session, job.input, job.key)).id, job.run);
  await assert.rejects(api.submit(job.session, job.input + ' changed', job.key));
  const file = (await api.artifacts(job.run)).artifacts.find((f) => f.name === 'hello.txt');
  assert.equal(file.run_id, job.run);
  assert(Buffer.from(await api.downloadArtifact(file.id)).equals(Buffer.from('Hello from Hexagon\n')));
  const session = await api.request('GET', '/sessions/' + encodeURIComponent(job.session));
  assert.equal(session.state, 'closed');
  const result = {
    language,
    events: events.length,
    recovered: saved.events.length + tail.events.length,
    wrongCursorMissing: 2,
    closed: true,
    retained: true,
    bytes: file.size,
  };
  await writeFile(join(folder, 'result.json'), JSON.stringify(result));
  console.log(result);
}
