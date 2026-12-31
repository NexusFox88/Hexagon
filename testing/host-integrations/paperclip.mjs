import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const [server, dir, adapter] = process.argv.slice(2).map((x) => path.resolve(x));
process.env.PAPERCLIP_HOME = fs.mkdtempSync(path.join(dir, 'paper-'));
process.env.HEXAGON_PAPERCLIP_BINDING = path.join(dir, 'fixture.mjs');
const store = await import(path.join(server, 'dist/services/adapter-plugin-store.js'));
const loader = await import(path.join(server, 'dist/adapters/plugin-loader.js'));
assert.ok(store.getAdapterPluginStorePath().startsWith(process.env.PAPERCLIP_HOME + '/'));
assert.deepEqual(store.listAdapterPlugins(), []);
const record = {
  packageName: 'paperclip-adapter-hexagon',
  type: 'hexagon',
  localPath: adapter,
  installedAt: new Date().toISOString(),
};
const { type } = await loader.loadExternalAdapterPackage(record.packageName, adapter);
assert.equal(type, record.type);
store.addAdapterPlugin(record);
try {
  const assignment = { task: randomUUID(), company: randomUUID(), agent: randomUUID(), round: 'first' };
  const save = () => fs.writeFileSync(path.join(dir, 'task.json'), JSON.stringify(assignment));
  save();
  const db = new DatabaseSync(path.join(dir, 'destination.db'));
  const effects = () => db.prepare('SELECT COUNT(*) AS n FROM checks WHERE task=?').get(assignment.task).n;
  let dispatches = 0;
  const wake = async (options = {}) => {
    const plugin = await loader.reloadExternalAdapter(type);
    assert.equal((await plugin.testEnvironment()).status, 'pass');
    return plugin.execute({
      agent: { id: assignment.agent, companyId: assignment.company },
      context: { taskId: assignment.task },
      runId: randomUUID(),
      onDispatch: () => dispatches++,
      ...options,
    });
  };
  assert.equal((await wake({ agent: { id: assignment.agent, companyId: randomUUID() } })).exitCode, 1);
  const race = await Promise.all([wake(), wake()]);
  assert.ok(race.some((x) => x.exitCode === 0));
  assert.equal((await wake()).exitCode, 0);
  assert.equal(effects(), 1);
  assert.equal(dispatches, 1);
  assignment.round = 'second';
  save();
  assert.equal((await wake()).exitCode, 0);
  assert.equal(effects(), 2);
  assignment.round = 'third';
  assignment.failCleanup = true;
  save();
  assert.equal((await wake()).exitCode, 1);
  assert.equal((await wake()).errorCode, 'cleanup_pending');
  assert.equal(effects(), 3);
  const { default: bind } = await import(process.env.HEXAGON_PAPERCLIP_BINDING);
  const { job } = await bind({ company: assignment.company, agent: assignment.agent, task: assignment.task });
  const release = job.operation('cleanup_third');
  const pending = await release.read();
  assert.equal(pending.state, 'active');
  assert.equal((await job.operation('third').read()).state, 'applied');
  assert.ok(!fs.existsSync(path.join(dir, 'temporary-resource')));
  await release.resolve(pending, JSON.parse(fs.readFileSync(path.join(dir, 'cleanup-proof.json'))));
  assert.equal((await wake()).exitCode, 0);
  assert.equal(effects(), 3);
  // A scheduler continuation can observe an approval, never grant it.
  assignment.round = 'requires_review';
  assignment.review = { generation: randomUUID() };
  assignment.failCleanup = false;
  save();
  assert.equal((await wake()).errorCode, 'effect_waiting');
  assert.equal((await wake()).errorCode, 'effect_waiting');
  assert.equal(effects(), 3);
  assert.equal(dispatches, 3);
  const { Hexagon } = await import('../../sdk/typescript/dist/index.js');
  const { base, token } = JSON.parse(fs.readFileSync(path.join(dir, 'owner.json')));
  const reviewer = (await new Hexagon(base, token).tracked(job.id)).operation(assignment.round);
  await reviewer.decide(await reviewer.read(), true);
  const valid = assignment.review.generation;
  assignment.review.generation = randomUUID();
  save();
  assert.equal((await wake()).exitCode, 1);
  assert.equal(effects(), 3);
  assignment.review.generation = valid;
  save();
  assert.equal((await wake()).exitCode, 0);
  assert.equal((await wake()).exitCode, 0);
  assert.equal(effects(), 4);
  assert.equal(dispatches, 4);
  await job.finish();
  db.close();
} finally {
  store.removeAdapterPlugin(type);
  assert.equal(await loader.reloadExternalAdapter(type), null);
  assert.deepEqual(store.listAdapterPlugins(), []);
}
console.log(
  'Paperclip: fresh install, tenant check, duplicate wake, second round, owner handoff, interrupted cleanup, receipt recovery and uninstall passed.',
);
