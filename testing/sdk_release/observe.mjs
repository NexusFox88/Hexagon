// Copy beside a clean npm install. The parent supplies a test token through stdin.
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Hexagon } from 'hexagon-agent-sdk';
import { mobileTimeline } from 'hexagon-agent-sdk/mobile';

const { base, token, run, op, cache, key, receipt } = JSON.parse(readFileSync(0, 'utf8'));
const api = new Hexagon(base, token);
const job = await api.tracked(run);
if (op === 'migrated') {
  const store = Hexagon.embedded('remote-copy.db', 'tenant');
  const local = store.track('import', key);
  local.emit('first','import.checked');
  local.finish();
  assert.equal(await local.sync(api), run);
  const kinds = [];
  for await (const event of job.replay()) kinds.push(event.type);
  assert.deepEqual(kinds, ['run.started', 'import.checked', 'run.completed']);
  store.close();
} else if (op === 't07-pending' || op === 't07-committed') {
  const state = await job.operation(key).read();
  assert.equal(state.intent_ref, 'refund_500');
  assert.equal(state.state, op === 't07-pending' ? 'active' : 'applied');
} else if (op === 'effect') {
  const never = () => assert.fail('unexpected authorization or write');
  const recover = {intent: 'v1', authorize: never, execute: never, lookup: async () => receipt};
  await assert.rejects(job.effect('order', {...recover, intent:'changed'}), /intent_conflict/);
  await assert.rejects(job.effect('new', {...recover, maxReads:0}), /budget/);
  assert.equal((await job.effect('new', {...recover, authorize: async () => false})).outcome, 'blocked');
  assert.equal((await job.effect('order', recover)).reply, 'private-order');
  assert.equal((await job.effect('order', recover)).reply, 'private-order');
  const rows = [];
  const effect = {
    intent: 'v2', authorize: () => true,
    execute: async grant => { rows.push({...grant, receipt_id: randomUUID(), stop_id: randomUUID(),
      outcome:'applied', reply:'private-second'}); },
    lookup: async () => rows[0] ?? null,
  };
  const concurrent = await Promise.all([job.effect('other', effect), job.effect('other', effect)]);
  assert.equal(rows.length, 1);
  assert.ok(concurrent.every(r => r.outcome === 'unknown' || r.reply === 'private-second'));
  assert.equal((await job.effect('other', effect)).reply, 'private-second');
  const counts = job.effectMetrics.snapshot();
  assert.equal(counts.execution_attempts, 1);
  assert.equal(counts.confirmed_effects, 2);
  assert.equal(counts.blocked_attempts, 1);
  assert.equal(counts.reconciliation_reads, 5);
  assert.equal(counts.recovered_receipts + counts.unknown_outcomes, 4);
  assert.equal(counts.unauthorized_attempts, 0);
  console.log(JSON.stringify(rows[0]));
} else if (op === 'claim') {
  console.log(JSON.stringify(await job.operation('write').claim('invoice_v1')));
} else if (op === 'recover') {
  const handle = job.operation('write');
  const result = await job.effect('write', {intent:'invoice_v1', authorize:() => false,
    execute: () => assert.fail('duplicate dispatch'), lookup: () => receipt});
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
