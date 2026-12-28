// Measure a locally built archive over rate-limited loopback. No public download or human timing claim.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, readdir, stat, writeFile, unlink } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve, basename } from 'node:path';
import { performance } from 'node:perf_hooks';

const input = process.argv[2];
const rate = Number(process.env.HEXAGON_TEST_MBIT || 100);
if (
  !input?.endsWith('.tar.gz') ||
  !process.argv.includes('--allow-guest-model-key') ||
  !(rate >= 1 && rate <= 1000)
)
  throw Error(
    'Pass a trusted local .tar.gz and --allow-guest-model-key. Validation and inference may incur charges.',
  );
const model = {};
for (const k of ['HEXAGON_MODEL_URL', 'HEXAGON_MODEL_ID', 'HEXAGON_MODEL_KEY']) {
  if (!process.env[k]) throw Error('Set ' + k);
  model[k] = process.env[k];
}
process.umask(0o077);
const source = resolve(input),
  archive = basename(source);
const size = (await stat(source)).size;
const cwd = resolve('.local/boxlite-trials', randomUUID());
const env = {
  HOME: join(cwd, 'home'),
  PATH: '/usr/bin:/bin',
  LANG: 'C',
  BOXLITE_REST_URL: 'https://example.invalid',
};
const data = join(env.HOME, '.hexagon/boxlite');
const load = async (path) => JSON.parse(await readFile(path, 'utf8'));
await mkdir(cwd, { mode: 0o700, recursive: true });
for (const dir of ['home', 'app']) await mkdir(join(cwd, dir));
console.log('Private evidence:', cwd);
const result = {
  platform: process.platform,
  arch: process.arch,
  archiveBytes: size,
  mbit: rate,
  source: 'loopback',
  input: 'preconfigured',
  stagesMs: {},
  passed: false,
};
const save = () => writeFile(join(cwd, 'timing.json'), JSON.stringify(result, null, 2), { mode: 0o600 });
async function run(cmd, args, consent = false) {
  const child = spawn(cmd, args, {
    cwd,
    env: consent ? { ...env, ...model } : env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.resume();
  let code;
  child.stderr.on('data', (buf) => {
    code ??= buf.toString().match(/Hexagon: ([a-z0-9_]+)/)?.[1];
  });
  const rc = await new Promise((ok, fail) => {
    child.once('error', fail);
    child.once('close', ok);
  });
  if (rc !== 0) throw Error(code ?? cmd + '_failed');
}
const server = createServer((req, res) => {
  const range = req.headers.range?.match(/^bytes=(\d+)-$/);
  const start = range ? Number(range[1]) : 0;
  if (start >= size) {
    res.writeHead(416);
    res.end();
    return;
  }
  res.setHeader('Content-Length', size - start);
  if (start) {
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${start}-${size - 1}/${size}`);
  }
  const stream = createReadStream(source, { start });
  res.on('close', () => stream.destroy());
  stream.pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = 'http://127.0.0.1:' + server.address().port;
const start = performance.now();
const mark = async (stage) => {
  result.stagesMs[stage] = Math.round(performance.now() - start);
  console.log(stage, result.stagesMs[stage] + ' ms');
  await save();
};
try {
  const curl = ['-fsS', '--limit-rate', String(Math.floor((rate * 1e6) / 8)), '--output', archive];
  await run('curl', [...curl, url]);
  await mark('download');
  await run('shasum', ['-a', '256', '-c', source + '.sha256']);
  await mark('checksum');
  await run('tar', ['-xzf', archive, '-C', 'app']);
  await unlink(join(cwd, archive));
  await mark('extraction');
  const launched = performance.now();
  await run('app/hexagon', ['quickstart', '--sandbox', 'boxlite', '--allow-guest-model-key'], true);
  await mark('cleanupAndReadback');
  const journal = await load(join(data, 'first-task.json'));
  assert.equal(journal.phase, 'complete');
  result.commandToResultMs = journal.verified - journal.started;
  result.launchToExitMs = Math.round(performance.now() - launched);
  assert.equal(await readFile(join(data, 'hello.txt'), 'utf8'), 'Hello from Hexagon\n');
  assert.deepEqual(await readdir(join(data, 'boxlite/boxes')), []);
  await run('app/hexagon', ['quickstart', '--resume']);
  const same = await load(join(data, 'first-task.json'));
  assert.deepEqual(same, journal);
  result.passed = result.stagesMs.cleanupAndReadback <= 300000;
  await mark('resume');
  assert(result.passed, 'first_use_over_budget');
} finally {
  server.close();
  await save();
  if (result.passed) await run('app/hexagon', ['stop']);
}
