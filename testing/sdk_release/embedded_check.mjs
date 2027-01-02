import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { Hexagon, Observer } from 'hexagon-agent-sdk';

const db = new DatabaseSync('history.db');
const hx = Hexagon.embedded(db, 'alice');
const other = Hexagon.embedded(db, 'bob');
assert.deepEqual(other.track('shop', 'week').replay(), []);
const job = hx.track('shop', 'week');
assert.deepEqual(
  job.replay().map((e) => e.type),
  ['agent.claimed', 'agent.progress'],
);
const trace = {
  resourceSpans: [
    {
      scopeSpans: [
        { spans: [{ traceId: 'a'.repeat(32), spanId: '1'.repeat(16), name: 'private-input' }] },
      ],
    },
  ],
};
job.importOtlp(trace);
job.importOtlp(trace);
job.finish();
assert.equal(job.replay('2').length, 2);
assert.throws(() => job.emit('after', 'late'), /finished/);
const copy = Hexagon.embedded(':memory:', 'alice');
assert.deepEqual(copy.restore('shop', 'week', job.export()).export(), job.export());
copy.close();
const never = () => assert.fail('duplicate write');
const resume = { execute: never, intent: 'charge', lookup: () => null };
const evidence = JSON.parse(readFileSync('paid.json', 'utf8'));
assert.equal((await hx.effects.execute('bill', resume)).outcome, 'unknown');
await assert.rejects(hx.effects.execute('bill', { ...resume, intent: 'different' }), /conflict/);
await assert.rejects(
  hx.effects.execute('bill', { ...resume, lookup: () => ({ ...evidence, scope: 'bob' }) }),
  /mismatch/,
);
assert.equal((await hx.effects.execute('bill', { ...resume, lookup: () => evidence })).reply, 'paid');
let count = 0;
let ack;
const effect = {
  intent: 'order',
  execute: async (grant) => {
    count++;
    await new Promise((r) => setTimeout(r, 15));
    ack = { ...grant, receipt_id: 'r2', reply: 'node' };
  },
  lookup: () => ack,
};
await Promise.all(Array.from({ length: 12 }, () => hx.effects.execute('second', effect)));
assert.equal(count, 1);
hx.close();
other.close();
assert.ok(db.prepare('SELECT 1').get());
db.close();
const obs = Observer.sqlite('history.db', 'report', '42');
obs.record({ type: 'progress', secret: 'private' });
assert.equal(await obs.close(5000), true);
assert.equal(obs.stats.delivered, 1);
const flaky = new Observer(async () => {
  throw Error('offline');
}, 1);
const seen = [];
for await (const e of flaky.tap([{ type: 'started' }, { type: 'result' }])) seen.push(e.type);
assert.deepEqual(seen, ['started', 'result']);
assert.ok(await flaky.close());
assert.deepEqual(flaky.stats, { failed: 1, dropped: 1, pending: 0, delivered: 0 });
