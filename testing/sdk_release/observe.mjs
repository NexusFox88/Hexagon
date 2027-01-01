// Copy beside a clean npm install. The parent supplies a test token through stdin.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Hexagon } from 'hexagon-agent-sdk';
import { mobileTimeline } from 'hexagon-agent-sdk/mobile';

const { base, token, run, op, cache, key, receipt } = JSON.parse(readFileSync(0, 'utf8'));
const api = new Hexagon(base, token);
const job = await api.tracked(run);
if (op === 'claim') {
  console.log(JSON.stringify(await job.operation('write').claim('invoice_v1')));
} else if (op === 'recover') {
  const handle = job.operation('write');
  const result = await handle.recover('invoice_v1', () => receipt);
  assert.deepEqual(result.reply, receipt.reply);
  assert.equal(result.outcome, receipt.outcome);
  await assert.rejects(handle.recover('invoice_v1', () => ({
    ...receipt, generation: run,
  })), /operation_receipt_mismatch/);
  console.log(JSON.stringify(result));
} else if (op === 'pending') {
  let count = 0;
  const result = await job.operation('write').recover('invoice_v1', () => {
    count++;
    return null;
  }, { maxReads: 2, delayMs: 0 });
  assert.deepEqual(result, { outcome: 'unknown', reads: 2 });
  assert.equal(count, 2);
} else if (op === 'catchup') {
  const ids = [];
  for await (const event of job.replay('1')) ids.push(event.id);
  console.log(JSON.stringify(ids));
} else if (op === 'start') {
  await job.capture(() => [{ type: 'tool_call', arguments: 'should-stay-private' }]);
} else if (op === 'finish') {
  assert.equal((await api.track('shop', key)).id, run);
  await job.finish('completed');
} else {
  const rows = [];
  for await (const event of job.watch(cache)) {
    rows.push([event.id, event.type]);
    if (op === 'detach') break;
  }
  if (op === 'replay') {
    const data = new Map();
    const view = () => mobileTimeline({
      run, scope: 'private-fixture',
      storage: {
        getItem: k => data.get(k) ?? null,
        setItem: (k, v) => data.set(k, v),
        removeItem: k => data.delete(k),
      },
      load: async after => job.page(after),
    });
    const initial = await view().resume();
    assert(initial.terminal);
    assert.deepEqual(initial.events.map(e => [e.id, e.type]), rows);
    assert.equal((await view().resume()).changed, false);
  }
  console.log(JSON.stringify(rows));
}
