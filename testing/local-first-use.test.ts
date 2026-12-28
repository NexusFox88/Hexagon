import { createHash, randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import {
  guestModelUrl,
  localChat,
  localChatConnection,
  modelNames,
} from '../integrations/models/boxlite-local.js';
import { openaiModelConnection } from '../integrations/models/openai-compatible.js';
// @ts-expect-error Browser module shared with the Console.
import * as tasks from '../apps/console/local-task.js';
const { readSnapshot, uploadFiles, sample, readReport, submitTask, definitionFor, reportCode } = tasks;
// @ts-expect-error Browser module shared with the Console.
import { repeatCode, sampleMatches } from '../apps/console/local-example.js';

// @ts-expect-error Browser module shared with the Console.
import { canDefaultModel } from '../apps/console/local-workspace.js';

const vm = { base_url: 'http://127.0.0.1:11434/v1', model: 'qwen3:4b' };
it('requires explicit selection of local models even when they are the only saved connection', () => {
  for (const config of [
    vm, undefined, {}, { base_url: 'http://127.0.0.1:1234/v1' }, { base_url: 'https://localhost/v1' },
    { base_url: 'https://127.0.0.1/v1' }, { base_url: 'https://[::1]/v1' },
    { base_url: 'https://host.boxlite.internal:18931' },
  ]) expect(canDefaultModel(config)).toBe(false);
  expect(canDefaultModel({ base_url: 'https://api.example.com/v1' })).toBe(true);
});

const file = (name: string, source = 'x') => new File([source], name);
it('only maps exact model addresses for local BoxLite', async () => {
  expect(guestModelUrl(vm)).toBe('http://host.boxlite.internal:11434/v1');
  expect(localChatConnection.config.safeParse(vm).success).toBe(true);
  expect(openaiModelConnection.config.safeParse(vm).success).toBe(false);
  expect(localChat({ ...vm, base_url: 'http://127.0.0.1:1234/v1' })).toBeTruthy();
  for (const base_url of [
    'http://127.0.0.1:11434/v1/',
    'http://127.0.0.1:1234/v1?to=x',
    'http://127.0.0.1:8787/v1',
    'http://localhost:11434/v1',
    'http://example.com/v1',
    'http://a@127.0.0.1:11434/v1',
  ]) {
    expect(localChatConnection.config.safeParse({ ...vm, base_url }).success).toBe(false);
  }
  await expect(localChatConnection.validate(vm, 'fixture')).rejects.toThrow('local_model_no_credential');
  expect(localChat({ ...vm, headers: {} })).toBeNull();
  expect(
    modelNames({ data: [{ id: 'a/b:c' }, { id: 'a/b:c' }, null, { id: '<script>' }, { id: 'bad\nname' }, {}] }),
  ).toEqual(['a/b:c']);
  expect(modelNames({ data: Array.from({ length: 80 }, (_, i) => ({ id: 'm' + i })) })).toHaveLength(32);
});
it('rejects partial imports, hidden paths, binary data, common credentials and aliases', async () => {
  for (const name of [
    '.env',
    '../a.js',
    'dir/file.py',
    'secrets.txt',
    'id_rsa.txt',
    'x.md.exe',
    'a.json',
    'config.ts',
    'A.JS',
  ]) {
    await expect(readSnapshot([file('a.js'), file(name)])).rejects.toThrow('file_name');
  }
  await expect(readSnapshot([file('a.js', ' ')])).rejects.toThrow('file_text');
  await expect(readSnapshot([file('a.js', '\x00')])).rejects.toThrow('file_text');
  await expect(readSnapshot([file('a.js', 'password = "fixture"')])).rejects.toThrow('file_secret');
  await expect(readSnapshot([file('a.js', 'x'.repeat(131073))])).rejects.toThrow('file_size');
  await expect(readSnapshot(Array(9).fill(file('a.js')))).rejects.toThrow('file_count');
  const source = '\ufeffconst pi = "\u03c0";\n';
  const snapshot = await readSnapshot([file('a.js', source)]);
  expect(Buffer.from(uploadFiles(snapshot)[0].content_base64, 'base64').toString()).toBe(source);
});
it('keeps separate receipts on partial failure and never resubmits a lost acknowledgement', async () => {
  const api = vi.fn(async (_method: string, path: string, body: any, headers: any = {}) => {
    if (path === '/sessions') return { id: body.name };
    if (path.endsWith('/files')) return {};
    expect(body.origin.request_id).toEqual(headers['Idempotency-Key']);
    if (path.includes('/review/')) throw Error('lost');
    return { id: 'ok' };
  });
  const jobs = ['review', 'tests'].map((role) => ({ phase: 'planned', key: randomUUID(), role }));
  const save = vi.fn();
  const start = (job: (typeof jobs)[number]) =>
    submitTask({
      api,
      save,
      job,
      files: uploadFiles([sample]),
      prompt: 'check',
      definition: definitionFor('sandbox', 'model', job.role),
    });
  await Promise.allSettled(jobs.map(start));
  expect(jobs[0]).toMatchObject({ session: 'review', phase: 'submitting' });
  expect(jobs[1]).toMatchObject({ session: 'tests', run: 'ok', phase: 'observing' });
  for (const j of jobs) await expect(start(j)).rejects.toThrow('already_started');
  expect(api).toHaveBeenCalledTimes(6);
});
it('checks content, size and ownership before exposing downloads or SDK code', async () => {
  const job = { session: randomUUID(), run: randomUUID(), role: 'review' };
  const content = new TextEncoder().encode('review');
  const sha256 = createHash('sha256').update(content).digest('hex');
  const report = {
    id: randomUUID(),
    name: 'review.md',
    run_id: job.run,
    session_id: job.session,
    size: content.length,
    sha256,
  };
  const read = (override: object) =>
    readReport(
      async (_: string, path: string) =>
        path.endsWith('/content') ? content.buffer : { artifacts: [{ ...report, ...override }] },
      job,
    );
  expect((await read({})).text).toBe('review');
  for (const mismatch of [
    { size: 0 },
    { size: 2 },
    { size: 1048577 },
    { sha256: '' },
    { run_id: 'wrong' },
    { session_id: 'wrong' },
    { name: 'other.md' },
  ])
    await expect(read(mismatch)).rejects.toThrow();
  const connections = [
    { id: randomUUID(), kind: 'sandbox', provider: 'boxlite', version: 1 },
    { id: randomUUID(), kind: 'model', config: { unrelated: 'private-marker' }, version: 2 },
  ];
  const programs = await repeatCode('/test', job, { id: job.session, definition: { connections } }, [
    { path: 'f.py', sha256 },
  ]);
  expect(programs.demo).toBe(false);
  for (const lang of ['python', 'typescript']) {
    expect(programs[lang]).toContain('--start');
    expect(programs[lang]).toContain('--close');
    expect(programs[lang]).toContain(sha256);
    expect(programs[lang]).not.toContain('private-marker');
    expect(reportCode(lang, '/test', job, report)).not.toContain('submit(');
  }
});

it('measures the exact trusted demo file and never runs a same-name upload', async () => {
  expect(tasks.sampleCases.map((c: { actual: number }) => c.actual)).toEqual([5498, 5499, 5001]);
  expect(tasks.sampleCases.filter((c: { actual: number; expected: number }) => c.actual !== c.expected)).toEqual([
    { subtotal: 5000, expected: 5000, actual: 5499 },
  ]);
  expect(tasks.sampleLine).toBe(4);
  expect(tasks.passingComparison).toBe('subtotal >= 5000');
  expect(
    tasks.comparisonChecks.filter((c: { failedSubtotals: number[] }) => !c.failedSubtotals.length),
  ).toHaveLength(1);
  expect(
    tasks.comparisonChecks.find((c: { condition: string }) => c.condition === 'subtotal < 5000').failedSubtotals,
  ).toEqual([4999, 5000, 5001]);
  const sha256 = createHash('sha256').update(sample.source).digest('hex');
  expect(await sampleMatches([{ path: sample.name, sha256 }])).toBe(true);
  expect(await sampleMatches([{ path: sample.name, sha256: '0'.repeat(64) }])).toBe(false);
});
