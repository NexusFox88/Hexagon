// Copy beside a clean npm install. The parent supplies a test token through stdin.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Hexagon } from 'hexagon-agent-sdk';
import { mobileTimeline } from 'hexagon-agent-sdk/mobile';

const { base, token, run, op, cache, key } = JSON.parse(readFileSync(0, 'utf8'));
const api = new Hexagon(base, token);
const job = await api.tracked(run);
if (op === 'start') {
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
