import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { Hexagon } from 'hexagon-agent-sdk';

function client(role) {
  const { base, token } = JSON.parse(readFileSync(role + '.json'));
  return new Hexagon(base, token);
}
const app = client('client');
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFile } from 'node:fs/promises';
const [phase, taskId, runId] = process.argv.slice(2);
const task = await app.tracked(taskId);
async function runCommand() {
  // A detached writer inherits stdout. A process exit alone cannot certify complete output.
  const writer = `
    const until = Date.now()+10000;
    const interval=setInterval(()=>{
      if(Date.now()>until) process.exit(1);
      if(require('node:fs').existsSync('release-output')){
        clearInterval(interval);
        process.stdout.write('complete');
      }
    },10)`;
  const script = `const {spawn}=require('node:child_process');
 require('node:fs').writeFileSync('only-once','paid',{flag:'wx'});
 const child=spawn(process.execPath,['-e',${JSON.stringify(writer)}],{stdio:['ignore',1,2]});
 child.unref();`;
  const proc = spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  const receipt_id = randomUUID(),
    stop_id = randomUUID();
  proc.stdout.on('data', (buf) => {
    output += buf;
  });
  const closed = once(proc, 'close');
  const [code] = await once(proc, 'exit');
  assert.equal(code, 0);
  assert.equal(output, '');
  await writeFile(stop_id, JSON.stringify({ code, pid: proc.pid }), { flag: 'wx' });
  await writeFile('release-output', 'exit observed', { flag: 'wx' });
  await closed;
  assert.equal(output, 'complete');
  await writeFile(receipt_id, output, { flag: 'wx' });
  return { receipt_id, stop_id, outcome: 'applied' };
}
const { Mastra } = await import('@mastra/core/mastra');
const { createWorkflow, createStep } = await import('@mastra/core/workflows');
const { LibSQLStore } = await import('@mastra/libsql');
const { z } = await import('zod');

const shop = z.object({ order: z.string() });
const worker = async (runId) => {
  const step = createStep({
    id: 'hold',
    inputSchema: shop,
    outputSchema: shop,
    suspendSchema: z.object({ generation: z.string() }),
    resumeSchema: z.object({ generation: z.string() }),
    execute: async ({ inputData, resumeData, suspend }) => {
      const op = (await app.tracked(task.id)).operation('pay');
      const state = (await op.read()) ?? (await op.request(inputData.order));
      if (!resumeData) return suspend({ generation: state.generation });
      assert.equal(state.state, 'approved');
      assert.equal(resumeData.generation, state.generation);
      const receipt = await op.perform(inputData.order, runCommand, { generation: state.generation });
      assert.equal(receipt.state, 'applied');
      return inputData;
    },
  });
  const flow = createWorkflow({ id: 'checkout', inputSchema: shop, outputSchema: shop }).then(step).commit();
  const m = new Mastra({
    workflows: { checkout: flow },
    storage: new LibSQLStore({ id: 'trial', url: 'file:' + resolve('orders.db') }),
    logger: false,
  });
  return m.getWorkflow('checkout').createRun({ runId });
};

const run = await worker(runId);
if (phase === 'start') {
  const hold = await run.start({ inputData: { order: 'order1' } });
  assert.equal(hold.status, 'suspended');
} else {
  const state = await task.operation('pay').read();
  const result = await run.resume({ step: 'hold', resumeData: { generation: state.generation } });
  assert.equal(result.status, 'success');
  assert.equal(result.result.order, 'order1');
}
process.exit(0);
