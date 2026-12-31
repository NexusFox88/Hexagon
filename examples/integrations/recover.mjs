import { Hexagon } from 'hexagon-agent-sdk';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

export async function demo(client) {
  const dir = mkdtempSync(join(tmpdir(), 'hexagon-'));
  const path = join(dir, 'receipt.json');
  const job = await client.track('example', randomUUID());
  const grant = await job.operation('write_report').claim('revision_one');
  writeFileSync(path, JSON.stringify({ grant, receipt: randomUUID() }), { flag: 'wx', flush: true });
  // Simulate losing the acknowledgement. The local synchronous writer has returned.
  const stopped = randomUUID();
  const op = (await client.tracked(job.id)).operation('write_report');
  const pending = await op.read();
  const receipt = JSON.parse(readFileSync(path));
  assert.deepEqual(pending, receipt.grant);
  const result = await op.resolve(pending, {
    outcome: 'applied',
    receipt_id: receipt.receipt,
    stop_id: stopped,
  });
  assert.equal(result.state, 'applied');
  await job.finish();
  unlinkSync(path);
  rmdirSync(dir);
  console.log('Recovered one report', job.id);
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await demo(await Hexagon.local());
