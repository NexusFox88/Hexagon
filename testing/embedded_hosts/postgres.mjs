import { EffectStore, Observer } from 'hexagon-agent-sdk';
import { tool } from '@langchain/core/tools';
import pg from 'pg';
import assert from 'node:assert/strict';
const pool = new pg.Pool();
try {
  const store = await EffectStore.fromPostgres(pool, 'store');
  const never = () => {
    throw Error('unexpected call');
  };
  const value = await store.execute('invoice', { intent: 'v1', execute: never, lookup: never });
  assert.equal(value.reply, 'paid');
  let calls = 0;
  await Promise.all(
    Array.from({ length: 25 }, () =>
      store.execute('next', {
        intent: 'v2',
        execute: () => {
          calls++;
        },
        lookup: () => null,
      }),
    ),
  );
  assert.equal(calls, 1);
  store.close();
  console.log('PostgreSQL Python to Node replay, 25 Node calls, one send');
} finally {
  await pool.end();
}
const seen = [];
const obs = new Observer((e) => seen.push(e));
const read = tool(async () => 'train', { name: 'timetable', description: 'Return train.' });
assert.equal(await read.invoke('next', { callbacks: [obs.langchain()] }), 'train');
assert(await obs.close());
assert.deepEqual(seen, [{ type: 'tool_call' }, { type: 'tool_result' }]);
console.log('LangChain JS', obs.stats);
