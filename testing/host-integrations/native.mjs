import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { Hexagon } from 'hexagon-agent-sdk';
const { replay, failure } = await import(process.env.REPO + '/examples/integrations/readers/replay.mjs');
function client(role) {
  const { base, token } = JSON.parse(readFileSync(role + '.json'));
  return new Hexagon(base, token);
}
const app = client('client'),
  owner = client('owner');
async function test(name, run) {
  try {
    await run();
    console.log('PASS', name);
  } catch (err) {
    console.error('FAIL', name, err.name, err.message.slice(0, 290), err.stack.split('\n').slice(1, 4));
    process.exitCode = 1;
  }
}
const chunk = { run: 'r', type: 'TEXT_MESSAGE_CONTENT', seq: 1, delta: 'half' };
const finish = { run: 'r', type: 'RUN_FINISHED', seq: 2 };
await test('Vercel AI partial stream', async () => {
  const { readUIMessageStream } = await import('ai');
  const partial = replay('r', [chunk, chunk]);
  assert.equal(partial.complete, false);
  const stream = ReadableStream.from([
    { type: 'text-start', id: 'msg' },
    { type: 'text-delta', id: 'msg', delta: partial.text },
  ]);
  let message;
  for await (message of readUIMessageStream({ stream, terminateOnError: true })) {
  }
  assert.equal(message.parts[0].text, 'half');
  assert.equal(message.parts[0].state, 'streaming');
  assert(replay('r', [chunk, chunk, finish]).complete);
});
await test('assistant-ui replay boundary', async () => {
  const { createReplayBoundaryStream } = await import(
    './packages/core/src/react/runtimes/assistant-transport/replayBoundaryStream.ts'
  );
  const states = [];
  const stream = await createReplayBoundaryStream(
    new Response('halflive', { headers: { 'Aui-Replay-Content-Length': '4' } }),
    { setReplaying: (v) => states.push(v), waitForRender: async () => {} },
  );
  const parts = [];
  for await (const x of stream) parts.push(new TextDecoder().decode(x));
  assert.deepEqual(parts, ['half', 'live']);
  assert.deepEqual(states, [true, false]);
});
await test('assistant-stream expired Redis cursor', async () => {
  const { createClient } = await import('redis');
  const { createRedisResumableStreamStore } = await import(
    './packages/assistant-stream/src/resumable/stores/redis.ts'
  );
  const redis = await createClient({ url: 'redis://127.0.0.1:6379' }).connect();
  try {
    const store = createRedisResumableStreamStore(redis, { keyPrefix: 'trial' });
    const stream = randomUUID();
    await store.acquire(stream);
    await store.append(stream, new TextEncoder().encode('half'));
    const signal = AbortSignal.timeout(4000);
    const cursor = (await store.read(stream, '', signal).next()).value;
    assert(cursor);
    const keys = await redis.keys('trial:*');
    assert(keys.length >= 2);
    for (const key of keys) await redis.pExpire(key, 1);
    await new Promise((r) => setTimeout(r, 30));
    await assert.rejects(store.read(stream, cursor.id, signal).next(), /Stream not found/);
    assert.throws(() => replay('r', [finish]), /history_gap/);
  } finally {
    redis.destroy();
  }
});
await test('Open Design redaction', async () => {
  const { diagnoseClaudeCliFailure } = await import('./apps/daemon/src/claude-diagnostics.ts');
  const diag = diagnoseClaudeCliFailure({
    agentId: 'claude',
    exitCode: 1,
    stderrTail: 'ECONNREFUSED internal-canary',
    env: { ANTHROPIC_BASE_URL: 'http://127.0.0.1:9' },
  });
  assert.match(diag.message, /could not reach/i);
  const summary = failure(
    { tenant: 'trial', session: 'chat', run: 'attempt' },
    { ...diag, rpc_close_reason: 'stream_error' },
  );
  assert.equal(summary.reason, 'stream_error');
  assert.notEqual(summary.session, summary.run);
  assert(!JSON.stringify(summary).includes('internal-canary'));
});
await test('Vibe Kanban WebSocket reconnect', async () => {
  const { build } = await import('esbuild'),
    { WebSocketServer } = await import('ws');
  globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 3);
  globalThis.cancelAnimationFrame = clearTimeout;
  const dir = resolve('packages/web-core/src/shared/lib');
  writeFileSync('loop.ts', 'export async function openLocalApiWebSocket(url){return new WebSocket(url)}');
  await build({
    entryPoints: [dir + '/streamJsonPatchEntries.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    outfile: 'vibe.mjs',
    alias: {
      '@/shared/lib/localApiTransport': resolve('loop.ts'),
      '@/shared/lib/jsonPatch': dir + '/jsonPatch.ts',
    },
  });
  const { streamJsonPatchEntries } = await import('./vibe.mjs');
  const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await new Promise((r) => wss.once('listening', r));
  const task = await app.track('approval', randomUUID()),
    pending = await task.operation('pay').request('order');
  try {
    const first = { seq: 1, approval: pending.generation },
      second = { seq: 2, message: 'resumed' };
    let connections = 0;
    wss.on('connection', (ws) => {
      const list = ++connections === 1 ? [first] : [first, second];
      ws.send(
        JSON.stringify({ JsonPatch: list.map((value, i) => ({ op: 'add', path: '/entries/' + i, value })) }),
      );
      if (list.length === 2) ws.send(JSON.stringify({ finished: true }));
    });
    const connect = (initial, end) =>
      new Promise((yes, no) => {
        const timer = setTimeout(() => no(new Error('no patch')), 3000);
        const done = (v) => {
          clearTimeout(timer);
          ctrl.close();
          yes(v);
        };
        const ctrl = streamJsonPatchEntries('ws://127.0.0.1:' + wss.address().port, {
          initial: { entries: initial },
          [end]: done,
          onError: no,
        });
      });
    const snapshot = await connect([], 'onEntries');
    // A reconnect sends a full array of JSON Patch adds. Rebuild offscreen,
    // then swap once complete. Reusing a populated array would duplicate its prefix.
    const restored = await connect([], 'onFinished');
    assert.deepEqual(restored.slice(0, snapshot.length), snapshot);
    assert.deepEqual(restored, [first, second]);
    const op = (await owner.tracked(task.id)).operation('pay');
    assert.equal((await op.read()).generation, first.approval);
    await op.decide(await op.read(), false);
    await task.finish();
  } finally {
    for (const s of wss.clients) s.terminate();
    wss.close();
  }
});
await test('CopilotKit and AG-UI tool replay', async () => {
  const { AbstractAgent } = await import('@ag-ui/client');
  const { of } = await import('rxjs');
  const { ['\u0275connectWithoutEventVerification']: connect } = await import(
    './packages/core/src/utils/connect-replay.ts'
  );
  class Trial extends AbstractAgent {}
  const agent = new Trial({ threadId: 'thread' }),
    id = 'callA';
  const rows = [
    { type: 'RUN_STARTED', threadId: 'thread', runId: 'r' },
    { type: 'TOOL_CALL_START', toolCallId: id, toolCallName: 'purchase' },
    { type: 'TOOL_CALL_ARGS', toolCallId: id, delta: '{"item":1}' },
    { type: 'TOOL_CALL_END', toolCallId: id },
    { type: 'RUN_FINISHED', threadId: 'thread', runId: 'r' },
  ].map((e, i) => ({ ...e, seq: i + 1, run: 'r' }));
  const pages = [...rows.slice(0, 3), ...rows.slice(2)];
  const result = replay('r', pages);
  assert.equal(result.tools.get(id).args, '{"item":1}');
  let calls = [];
  const unique = new Map(pages.map((e) => [e.seq, e]));
  await connect(
    agent,
    { runId: 'r' },
    {
      onToolCallStartEvent: ({ event }) => {
        calls.push(event.toolCallId);
      },
    },
    (_, life) => {
      life.onReplayStarted();
      return of(...unique.values());
    },
  );
  assert.deepEqual(calls, [id]);
  assert.equal(agent.messages.at(-1).toolCalls[0].id, id);
});
await test('Mastra approval across processes and inherited output', async () => {
  const { execFileSync } = await import('node:child_process');
  const task = await app.track('checkout', randomUUID());
  const runId = randomUUID();
  const worker = (phase) =>
    execFileSync(process.execPath, ['mastra.mjs', phase, task.id, runId], {
      timeout: 30000,
      stdio: 'inherit',
    });
  worker('start');
  const op = (await owner.tracked(task.id)).operation('pay'),
    pending = await op.read();
  assert.equal(pending.state, 'waiting');
  await assert.rejects(task.operation('pay').decide(pending, true), { status: 403 });
  assert.equal((await op.read()).state, 'waiting');
  await op.decide(pending, true);
  worker('resume');
  const outcome = await op.read();
  assert.equal(outcome.state, 'applied');
  assert.equal(readFileSync(outcome.receipt_id, 'utf8'), 'complete');
  assert.equal(JSON.parse(readFileSync(outcome.stop_id)).code, 0);
  assert.equal(readFileSync('only-once', 'utf8'), 'paid');
  await task.finish();
});
process.exit(process.exitCode ?? 0);
