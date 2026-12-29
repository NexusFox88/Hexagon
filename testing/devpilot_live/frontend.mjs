// Use DevPilot's pinned XHR implementation with a real loopback HTTP response.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const [upstream, work, option] = process.argv.slice(2);
assert(!option || option === '--live-reject');
const live = Boolean(option);
const destination = live ? await mkdtemp(join(work, 'active-')) : work;
const workers = new Map();
const python = process.env.HEXAGON_PYTHON || 'python3';
const script = (name) => fileURLToPath(new URL(name, import.meta.url));
const clean = { ...process.env };
for (const key of Object.keys(clean)) if (key.startsWith('MINIMAX_')) delete clean[key];
const readTimeline = async (mode) =>
  JSON.parse(await readFile(join(destination, mode, 'timeline.json'), 'utf8'));
if (live) console.log('Active workspace', destination);

const { chromium } = createRequire(import.meta.url)(process.env.HEXAGON_RUNNER_BROWSER);
const source = await readFile(join(upstream, 'Frontend/lib/api.ts'), 'utf8');
assert.equal(
  createHash('sha256').update(source).digest('hex'),
  '096125614bd39260ddbd0d7daab7c97c98d1383d51bcf56a06cb01084979a74d',
);
const from = source.indexOf('export function ideAgentStream(');
const until = source.indexOf('\n}', source.indexOf('export function claudeCodeStream(')) + 2;
assert(from > 0 && until > from);
const code = ts.transpileModule(source.slice(from, until).replaceAll('export function ', 'function '), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
const ticket = randomUUID();
let dropped = false;
const server = createServer(async (req, res) => {
  if (req.url === '/' + ticket && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
    return res.end('<!doctype html><title>DevPilot replay</title>');
  }
  if (req.url === '/mobile.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    return res.end(await readFile(new URL('../../sdk/typescript/dist/mobile.js', import.meta.url)));
  }
  const match = /^\/page\/(react|claude)\/(\d+)$/.exec(req.url);
  if (match && req.headers['x-test-ticket'] === ticket && !live) {
    const child = spawn(python, [script('./view.py'), join(destination, match[1]), 'page', match[2]], {
      env: clean,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let data = '';
    child.stdout.on('data', (line) => (data += line));
    child.on('close', (code) => {
      if (code) {
        res.writeHead(403);
        res.end();
        return;
      }
      const page = JSON.parse(data);
      page.events = page.events.slice(0, 16);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(page));
    });
    return;
  }
  const mode =
    req.url === '/project/ai/agent-stream'
      ? 'react'
      : req.url === '/project/ai/claude-code-stream'
        ? 'claude'
        : null;
  if (!mode || req.method !== 'POST' || req.headers['x-test-ticket'] !== ticket) {
    res.writeHead(404);
    return res.end();
  }
  const partial = req.headers['x-partial'] === '1';
  if (live && !workers.has(mode)) {
    assert(partial);
    const worker = spawn(python, [script('./active.py'), upstream, destination, mode], {
      stdio: ['ignore', 'inherit', 'inherit'],
    });
    workers.set(mode, new Promise((resolve) => worker.once('close', resolve)));
  }
  const viewer = spawn(
    python,
    [script('./view.py'), join(destination, mode), partial ? 'interrupt' : 'full'],
    { stdio: ['ignore', 'pipe', 'inherit'], env: clean },
  );
  const status = new Promise((resolve) => viewer.once('close', resolve));
  res.on('close', () => {
    if (viewer.exitCode === null) viewer.kill();
  });
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
  // Break frames across HTTP writes, including during live execution.
  for await (const text of viewer.stdout) {
    for (let i = 0; i < text.length; i += 67) {
      res.write(text.subarray(i, i + 67));
      await new Promise((resolve) => setTimeout(resolve, 4));
    }
  }
  if ((await status) !== 0) return res.destroy();
  if (partial) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    dropped = true;
    return res.destroy();
  }
  res.end();
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({ channel: 'chrome', headless: true, env: clean });
try {
  for (const mode of ['react', 'claude']) {
    if (!live) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.goto('http://127.0.0.1:' + server.address().port + '/' + ticket);
      const run = (await readFile(join(destination, mode, 'run'), 'utf8')).trim();
      const read = async () =>
        page.evaluate(
          async ({ run, mode, ticket }) => {
            const { mobileTimeline } = await import('/mobile.js');
            let cursor;
            const view = mobileTimeline({
              scope: 'private-browser',
              run,
              storage: localStorage,
              load: async (after) => {
                cursor = after;
                return (
                  await fetch('/page/' + mode + '/' + after, { headers: { 'X-Test-Ticket': ticket } })
                ).json();
              },
            });
            return { ...(await view.resume()), cursor };
          },
          { run, mode, ticket },
        );
      let snapshot = await read();
      assert.equal(snapshot.cursor, '0');
      assert.equal(snapshot.after, '16');
      await page.reload();
      for (let n = 0; n < 8 && !snapshot.terminal; n++) {
        const old = snapshot.after;
        snapshot = await read();
        assert.equal(snapshot.cursor, old);
      }
      assert(snapshot.terminal);
      assert.deepEqual(
        snapshot.events,
        (await readTimeline(mode)).map(({ id, type }) => ({ id, type })),
      );
      assert.equal((await read()).changed, false);
      await page.close();
      console.log('PASS', mode, 'browser SDK reload at 16 and authenticated resume to', snapshot.after);
    }
    let expected;
    for (const partial of live ? [true, false] : [true, false, false]) {
      const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await p.goto('http://127.0.0.1:' + server.address().port + '/' + ticket);
      await p.addScriptTag({ content: code });
      await p.evaluate(
        ({ mode, partial, ticket }) => {
          window.phases = [];
          window.done = [];
          window.errors = [];
          window.configManager = { init: async () => {}, backendUrl: location.origin };
          window.buildHeaders = async () => ({ 'X-Test-Ticket': ticket, 'X-Partial': partial ? '1' : '0' });
          const start = mode === 'react' ? window.ideAgentStream : window.claudeCodeStream;
          start(partial ? 'Review shipping fee' : 'Reopen run', 'shop', {
            onPhaseResult: (label) => phases.push(label),
            onDone: (s) => done.push(s),
            onError: (s) => errors.push(s),
          });
        },
        { mode, partial, ticket },
      );
      await p.waitForFunction(() => window.errors.length || window.done.length || window.phases.length > 0);
      if (partial) {
        for (let attempt = 0; attempt < 80 && !dropped; attempt++) await p.waitForTimeout(50);
        assert(dropped);
        dropped = false;
        await p.waitForTimeout(120);
        assert.equal(await p.evaluate(() => done.length), 0);
        assert.deepEqual(await p.evaluate(() => phases), ['run.started', 'agent.claimed']);
      } else {
        if (live) {
          await p.waitForFunction(() => window.phases.includes('devpilot.paired'));
          assert.equal(await p.evaluate(() => done.length + errors.length), 0);
          assert.equal(await p.evaluate(() => phases.includes('devpilot.proposed')), false);
          await writeFile(join(destination, mode, 'reconnected'), 'yes', { flag: 'wx', mode: 0o600 });
          assert.equal(await workers.get(mode), 0);
        }
        await p.waitForFunction(() => window.done.length || window.errors.length);
        await p.waitForTimeout(120);
        const timeline = await readTimeline(mode);
        expected = timeline.slice(0, -1).map((e) => e.type);
        assert.equal(timeline.at(-1).type, live ? 'run.cancelled' : 'run.completed');
        assert.equal(expected.filter((e) => e === 'devpilot.started').length, live ? 1 : 2);
        assert.deepEqual(await p.evaluate(() => phases), expected);
        assert.deepEqual(await p.evaluate(() => errors), live ? ['run.cancelled'] : []);
        assert.deepEqual(await p.evaluate(() => done), live ? [] : ['run.completed']);
      }
      await p.close();
    }
    console.log(
      'PASS',
      mode,
      'interrupted XHR after 2 events,',
      expected.length,
      'phases,',
      live ? 'one execution, rejected, no check or commit' : 'two clean reopens with one completion each',
    );
  }
} finally {
  await browser.close();
  server.closeAllConnections();
  server.close();
}
