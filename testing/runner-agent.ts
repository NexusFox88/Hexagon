import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
import type { Hexagon } from '../sdk/typescript/index.js';

export async function agentJourney(client: Hexagon, python: string) {
  const { tickRunner } = (await import(
    process.env.HEXAGON_TEST_TS_MODULE || '../sdk/typescript/index.js'
  )) as typeof import('../sdk/typescript/index.js');
  const root = await mkdtemp(join(tmpdir(), 'hx-review-'));
  const state = join(root, 'device');
  const repo = join(root, 'shop');
  const path = process.env.PYTHONPATH;
  process.env.PYTHONPATH = process.env.HEXAGON_TEST_PYTHON_PATH || resolve('sdk/python');
  try {
    const prep = spawnSync(python, ['testing/runner-agent.py', root], { encoding: 'utf8', timeout: 20000 });
    assert.equal(prep.status, 0, prep.stderr);
    const { exe } = JSON.parse(prep.stdout);
    const job = await client.track('existing-worker', randomUUID(), { workspace: 'ts-review' });
    const input = [
      { type: 'tool_call', data: { text: 'must stay local' } },
      { type: 'token', text: 'private' },
    ];
    await job.capture(() => input);
    const target = 'shop/delivery.py';
    const original = await readFile(join(repo, target), 'utf8');
    const files = { [target]: original.replace(' > FREE_DELIVERY_FROM', ' >= FREE_DELIVERY_FROM') };
    const action = await job.review({
      repo,
      state,
      checks: [exe, '-m', 'pytest', '-q', '--junitxml', '{report}'],
      files,
      python,
      remote: 'origin',
    });
    const tick = () => tickRunner(state, python);
    const latest = async () => (await client.runnerActions(job.id)).actions.at(-1)!;
    try {
      assert.equal(await tick(), 'review');
      const proposal = await latest();
      assert(proposal.review?.diff.includes('>= FREE_DELIVERY_FROM'));
      const revision = proposal.proposal!.revision;
      await client.decideAction(job.id, proposal.action_id, { decision: 'approve', revision });
      assert.equal(await tick(), 'recorded');
      assert.deepEqual((await latest()).receipt?.tests, { total: 3, failed: 0, skipped: 0 });
      for (const operation of ['commit', 'push'] as const) {
        await client.deliverAction(job.id, (await latest()).action_id, operation, revision);
        assert.equal(await tick(), 'recorded');
        assert.equal((await latest()).state, 'succeeded');
      }
      assert.equal((await client.externalRun(job.id)).state, 'completed');
      assert.equal((await job.page()).events.at(-1)?.type, 'run.completed');
      const ids = [];
      for await (const e of job.watch(join(root, 'view.sqlite'))) ids.push(e.id);
      assert.equal(ids.at(-1), String(ids.length));
      assert.equal(await tick(), 'idle');
      await assert.rejects(() =>
        job.openPullRequest({
          state,
          repository: 'example/shop',
          title: 'Wrong destination',
          base: 'main',
          revision,
          python,
        }),
      );
      console.log(
        'PASS SDK tracked files, owner review, green checks, Git commit, push, PR remote fence and replay',
      );
    } finally {
      await client.revokeRunner(action.runner_id);
    }
  } finally {
    if (path === undefined) delete process.env.PYTHONPATH;
    else process.env.PYTHONPATH = path;
    await rm(root, { recursive: true, force: true, maxRetries: 3 });
  }
}
