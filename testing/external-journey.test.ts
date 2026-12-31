import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { openDatabase } from '../modules/storage/database.js';
import { createServer } from '../apps/control-plane/server.js';
import { tokenDigest } from '../modules/credentials/api-auth.js';
import type { TimelineEvent } from '../sdk/typescript/index.js';
const { Hexagon, openSQLiteTimeline } = (await import(
  process.env.HEXAGON_TEST_TS_MODULE || '../sdk/typescript/index.js'
)) as typeof import('../sdk/typescript/index.js');

function python(input: Record<string, string>): Promise<any> {
  return new Promise((resolveResult, reject) => {
    const child = spawn('python3', ['testing/external-client.py'], {
      env: {
        ...process.env,
        PYTHONDONTWRITEBYTECODE: '1',
        PYTHONPATH: process.env.HEXAGON_TEST_PYTHON_PATH || resolve('sdk/python'),
        PYTHONOPTIMIZE: '',
        NO_PROXY: '127.0.0.1',
        no_proxy: '127.0.0.1',
      },
      timeout: 20000,
    });
    let out = '',
      err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) return reject(new Error(err || 'Python verification stopped'));
      try {
        resolveResult(JSON.parse(out));
      } catch {
        reject(new Error('Invalid Python verification output'));
      }
    });
    child.stdin.end(JSON.stringify(input));
  });
}

// Run the exact reviewed parser and dispatcher, with a simulated XHR transport.
// No other app code, network access or mobile credentials are needed.
async function checkPhone(fixture: string, frames: string[], rows: TimelineEvent[]) {
  const source = await readFile(join(fixture, 'api.ts'), 'utf8');
  expect(createHash('sha256').update(source).digest('hex')).toBe(
    '096125614bd39260ddbd0d7daab7c97c98d1383d51bcf56a06cb01084979a74d',
  );
  const start = source.indexOf('function _xhrAgentStream(');
  const end = source.indexOf('\n}', source.indexOf('function _dispatchAgentEvent(')) + 2;
  const ts = await import('typescript');
  const js = ts.transpileModule(source.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  class XHR {
    status = 200;
    readyState = 3;
    responseText = '';
    onreadystatechange = () => {};
    open() {}
    setRequestHeader() {}
    send() {
      const text = frames.join('');
      for (let i = 0; i < text.length; i += 17) {
        this.responseText += text.slice(i, i + 17);
        this.onreadystatechange();
      }
      this.readyState = 4;
      this.onreadystatechange();
    }
  }
  const parse = runInNewContext(js + '\n_xhrAgentStream', { XMLHttpRequest: XHR });
  const phases: string[] = [],
    done: string[] = [],
    errors: string[] = [];
  expect(
    await parse(
      '/replay',
      '',
      {},
      {
        onPhaseResult: (label: string) => phases.push(label),
        onDone: (s: string) => done.push(s),
        onError: (s: string) => errors.push(s),
      },
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
  expect(phases).toEqual(rows.slice(0, -1).map((e) => e.type));
  expect(done).toEqual(['Free delivery starts at INR 500. All three tests passed.']);
}

async function journey(fixture = '') {
  const dir = await mkdtemp(join(tmpdir(), 'hexagon-journey-'));
  const pool = openDatabase(process.env.TEST_DATABASE_URL!);
  const tenant = randomUUID(),
    token = randomUUID(),
    job = randomUUID();
  let app = createServer(pool);
  try {
    await pool.query('INSERT INTO tenants(id,name) VALUES ($1,$1)', [tenant]);
    await pool.query(
      "INSERT INTO api_keys(digest,tenant_id,label,role) VALUES ($1,$2,'test','application')",
      [tokenDigest(token), tenant],
    );
    const host = '127.0.0.1';
    const base = await app.listen({ host, port: 0 });
    const cfg = { base, token, job, dir, fixture };
    const producer = new Hexagon(base, token);
    const interrupted = await producer.track('receipt', randomUUID());
    await interrupted.claim();
    await interrupted.emit('edit', 'agent.tool_call');
    const receipt = randomUUID(), stop = randomUUID();
    const snapshot = await interrupted.recovery();
    const reconciled = await python({ ...cfg, mode: 'reconcile', run: interrupted.id, receipt, stop });
    expect(reconciled).toEqual(await interrupted.recovery());
    expect((await interrupted.reconcile(snapshot, {
      outcome: 'applied', receipt_id: receipt, stop_id: stop,
    })).id).toBe(reconciled.after);
    const rejected = await producer.track('missing', randomUUID());
    await rejected.claim();
    await rejected.reconcile(await rejected.recovery(), {
      outcome: 'not_applied', receipt_id: randomUUID(), stop_id: randomUUID(),
    });
    expect(await python({ ...cfg, mode: 'inspect', run: rejected.id })).toEqual(await rejected.recovery());
    const { run, saved, seen } = await python({ ...cfg, mode: fixture ? 'prepare' : 'create' });
    expect(seen).toHaveLength(8);
    expect(saved).toEqual(seen.slice(0, 6));
    await copyFile(join(dir, 'mobile.db'), join(dir, 'observer.db'));
    await app.close();
    app = createServer(pool);
    const fresh = await app.listen({ host, port: 0 });
    const client = new Hexagon(fresh, token);
    expect(await client.externalRun(run)).toMatchObject({ last_id: '8', state: 'running', external_id: job });
    if (!fixture)
      for (let n = 9; n <= 11; n++)
        await client.appendExternalEvent(run, {
          type: 'batch.written',
          data: { rows: n },
          source_id: String(n),
        });
    const report = await python({ ...cfg, base: fresh, mode: fixture ? 'repair' : 'finish', run });
    const reference = (await client.externalEvents(run)).events.map(({ id, type, data }) => ({
      id,
      type,
      data,
    }));
    expect(reference.map((e) => e.id)).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)));
    expect(report.rows).toEqual(reference);
    expect(report.attempts).toEqual(['0', '4']);
    const path = join(dir, 'observer.db');
    const store = await openSQLiteTimeline(path);
    try {
      const restored: TimelineEvent[] = [];
      for await (const event of client.followExternalRun(run, store)) restored.push(event);
      expect(restored).toEqual(reference);
    } finally {
      store.close();
    }
    const reopened = await openSQLiteTimeline(path);
    try {
      const persisted = [];
      for await (const row of reopened.read(run)) persisted.push(row);
      expect(persisted).toEqual(reference);
    } finally {
      reopened.close();
    }
    expect((await client.externalRun(run)).state).toBe('completed');
    expect(report.frames.slice(0, -1).map((f: string) => JSON.parse(f.slice(6)).id)).toEqual(
      reference.map((e) => e.id),
    );
    if (fixture) {
      expect(report.receipt).toMatchObject({ passed: 3, exit_code: 0 });
      expect(report.verification_calls).toBe(1);
      await checkPhone(fixture, report.frames, reference);
    }
  } finally {
    await app.close();
    await pool.end();
    await rm(dir, { recursive: true, force: true });
  }
}

describe.skipIf(!process.env.TEST_DATABASE_URL)('durable external journey', () => {
  it('rebuilds a batch export across HTTP server and client restarts in both SDKs', () => journey(), 30000);
  const fixture = process.env.HEXAGON_DEVPILOT_FIXTURE;
  if (fixture)
    it('recovers the DevPilot INR 500 repair through its original UI parser', () => journey(fixture), 60000);
});
