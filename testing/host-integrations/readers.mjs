import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { project, replay } from '../../examples/integrations/readers/replay.mjs';
import Provider from '../../examples/integrations/readers/promptfoo.mjs';
const sdk = createRequire(process.argv[2] + '/package.json')('@ag-ui/core/schemas');
const [start, args, end] = [
  sdk.ToolCallStartEventSchema.parse({ type: 'TOOL_CALL_START', toolCallId: 'tool', toolCallName: 'lookup' }),
  sdk.ToolCallArgsEventSchema.parse({ type: 'TOOL_CALL_ARGS', toolCallId: 'tool', delta: '{"probe":1}' }),
  sdk.ToolCallEndEventSchema.parse({ type: 'TOOL_CALL_END', toolCallId: 'tool' }),
].map((e, i) => ({ ...e, run: 'a', seq: i + 1 }));
const history = replay('a', [start, args, start, args, end]);
assert.equal(history.tools.size, 1);
assert.equal(history.tools.get('tool').args, args.delta);
assert.equal(history.complete, false);
assert.throws(() => replay('a', [start, end]), /gap/);
assert.throws(() => replay('a', [start, args, { ...args, delta: 'other' }]), /conflict/);
assert.throws(() => replay('b', [start]), /invalid/);
const scope = { tenant: 'demo', session: 'one', run: 'two', parent: 'root', pr: 7 };
const call = {
  ...scope,
  tool: 'write',
  kind: 'executed',
  callId: 'first',
  receipt: 'r1',
  args: 'private-canary',
};
const samples = [];
for (const events of [
  [call, { ...call, callId: 'second', receipt: 'r2' }],
  [call, call],
  [{ ...call, kind: 'requested' }],
  [{ ...call, kind: 'attribute' }],
]) {
  const p = project(scope, events);
  assert.deepEqual(p, project(scope, events));
  assert.doesNotMatch(JSON.stringify(p), /private-canary/);
  assert.equal(p.parent, project({ ...scope, run: 'root' }, []).run);
  const response = await new Provider().callApi(JSON.stringify({ scope, events }));
  assert.ok(p.unconfirmed ? response.error : response.output === JSON.stringify(p.order));
  samples.push(p);
}
assert.deepEqual(
  samples.map((p) => (p.unconfirmed ? null : p.order.length)),
  [2, 1, null, 0],
);
assert.throws(() => project(scope, [{ ...call, tenant: 'other' }]), /scope/);
writeFileSync(process.argv[2] + '/samples.json', JSON.stringify(samples));
console.log('AG-UI schemas, gap and replay checks and local Promptfoo provider passed.');
const { failure }=await import('../../examples/integrations/readers/replay.mjs');
const report=failure(scope,{rpc_close_reason:'empty_output',stderr:'private-canary',exitCode:0});
assert.notEqual(report.session,report.run);
assert.equal(report.reason,'empty_output');
assert.doesNotMatch(JSON.stringify(report),/private-canary/);
const chunk={type:'TEXT_MESSAGE_CONTENT',seq:1,run:'a',delta:'half'};
const restored=replay('a',[chunk,chunk]);
assert.equal(restored.text,'half');
assert.equal(restored.complete,false);
assert.equal(replay('a',[chunk,{type:'RUN_FINISHED',seq:2,run:'a'}]).complete,true);
