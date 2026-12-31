import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Hexagon } from '../../sdk/typescript/index.ts';
import { goose, registerOpenClaw } from '../../examples/integrations/tools/adapter.mjs';
const { base, token } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const hex = new Hexagon(base, token);
const job = await hex.track('tool', randomUUID());
const rows = new Map();
let deliver: () => void, start: () => void;
const dispatch = new Promise<void>((r) => {
  start = r;
});
const wait = new Promise<void>((r) => {
  deliver = r;
});
const bind = async () => ({
  job,
  id: 'charge',
  intent: 'order1',
  execute: async (grant: any) => {
    start();
    await wait;
    rows.set(grant.generation, randomUUID());
    throw new Error('Simulated lost acknowledgement');
  },
});
const server = goose(bind);
const client = new Client({ name: 'consumer', version: '1.0.0' });
const [local, remote] = InMemoryTransport.createLinkedPair();
await server.connect(remote);
await client.connect(local);
const factories = new Map();
registerOpenClaw(
  {
    registerTool(def: any, { name }: any) {
      factories.set(name, def);
    },
  },
  bind,
);
const factory = factories.get('run_check');
assert.equal(factory.create({ senderIsOwner: false }), null);
let current = true;
const tool = factory.create({
  senderIsOwner: true,
  assertInvocationCurrent() {
    assert.ok(current);
  },
});
const initial = client.callTool({ name: 'run_check', arguments: {} });
await dispatch;
assert.equal((await tool.execute('new-model', {})).content[0].text, 'active');
assert.equal(rows.size, 0);
deliver();
assert.ok((await initial).isError);
const op = job.operation('charge'),
  grant = (await op.read())!;
assert.equal(grant.state, 'active');
await op.resolve(grant, {
  receipt_id: rows.get(grant.generation),
  stop_id: randomUUID(),
  outcome: 'applied',
});
assert.equal((await tool.execute('replay', {})).content[0].text, 'applied');
assert.equal((await client.callTool({ name: 'check_status', arguments: {} })).content[0].text, 'applied');
assert.equal(rows.size, 1);
current = false;
assert.ok((await tool.execute('revoked', {})).isError);
await job.finish();
await client.close();
await server.close();
console.log('MCP SDK and OpenClaw tool contract share one verified effect. Revoked invocation blocked.');
const before=await hex.track('tool',randomUUID());
const cancelled=new AbortController();
cancelled.abort();
const {invoke}=await import('../../examples/integrations/tools/adapter.mjs');
await assert.rejects(invoke(async()=>({...await bind(),job:before}),true,cancelled.signal,()=>{}));
assert.equal(await before.operation('charge').read(),null);
await hex.cancelExternalRun(before.id);
await before.finish('cancelled',{stop_receipt:randomUUID()});
