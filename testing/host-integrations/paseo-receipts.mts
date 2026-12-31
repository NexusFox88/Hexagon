import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
const { MessageReceipts, messageReceiptsSchema, fingerprintRequest } = await import(
  process.env.PASEO_SERVER + '/dist/server/server/message-receipts/index.js'
);

const [scratch = mkdtempSync(tmpdir() + '/receipt-'), root = process.cwd(), crashCase] =
  process.argv.slice(2);
const agentId = 'test-agent';
const request = { text: 'Run the fixture once' };
const fingerprint = fingerprintRequest(request);
function receipts() {
  const db = new DatabaseSync(scratch + '/paseo.db');
  const sql = {
    exec: (s) => db.exec(s),
    get: (s, ...v) => db.prepare(s).get(...v),
    run: (s, ...v) => db.prepare(s).run(...v),
  };
  const database = { read: (f) => f(sql), write: (f) => f(sql) };
  messageReceiptsSchema.migrations[0].up(sql);
  const r = new MessageReceipts({
    database,
    legacyDirectory: scratch + '/absent',
    logger: { child: () => ({ warn() {}, info() {} }) },
  });
  return {
    r,
    close() {
      r.close();
      db.close();
    },
  };
}
const dest = new DatabaseSync(scratch + '/isolated-recipient.db');
dest.exec('CREATE TABLE IF NOT EXISTS inbox(id TEXT, agent TEXT, fingerprint TEXT, receipt TEXT)');
if (crashCase) {
  const { r } = receipts();
  await r.send({
    agentId,
    messageId: crashCase,
    request,
    send: async (before) => {
      await before();
      if (crashCase === 'accepted')
        dest.prepare('INSERT INTO inbox VALUES(?,?,?,?)').run(crashCase, agentId, fingerprint, randomUUID());
      process.kill(process.pid, 'SIGKILL');
      await new Promise(() => {});
    },
  });
  process.exit(4);
}
const { openDatabase } = await import(root + '/modules/storage/database.ts');
const { migrate } = await import(root + '/modules/storage/migrate.ts');
const { createServer } = await import(root + '/apps/control-plane/server.ts');
const { tokenDigest } = await import(root + '/modules/credentials/api-auth.ts');
const { Hexagon } = await import(root + '/sdk/typescript/index.ts');
const ledger = new DatabaseSync(scratch + '/evidence.db');
ledger.exec(
  'CREATE TABLE stops(id TEXT PRIMARY KEY, pid INTEGER, signal TEXT, run TEXT, cursor TEXT, message TEXT)',
);
ledger.exec(
  'CREATE TABLE matches(run TEXT, cursor TEXT, stop TEXT, receipt TEXT, effect TEXT, PRIMARY KEY(run,cursor))',
);
const pool = openDatabase(process.env.TEST_DATABASE_URL);
let app;
try {
  await migrate(pool);
  const tenant = randomUUID(),
    token = randomUUID();
  await pool.query('INSERT INTO tenants(id,name) VALUES ($1,$1)', [tenant]);
  await pool.query("INSERT INTO api_keys(digest,tenant_id,label,role) VALUES ($1,$2,'probe','application')", [
    tokenDigest(token),
    tenant,
  ]);
  app = createServer(pool);
  const client = new Hexagon(await app.listen({ host: '127.0.0.1', port: 0 }), token);
  const results = [];
  for (const messageId of ['accepted', 'no_receipt']) {
    const job = await client.track('paseo-test', messageId, { workspace: 'isolated' });
    const grant = await job.operation('send').claim('v1');
    const proc = spawnSync(
      process.execPath,
      [...process.execArgv, process.argv[1], scratch, root, messageId],
      { encoding: 'utf8', timeout: 15000 },
    );
    assert.equal(proc.signal, 'SIGKILL', proc.stderr);
    assert.equal(proc.error, undefined);
    const stop_id = randomUUID();
    const { r, close } = receipts();
    try {
      let replays = 0;
      const retry = (payload = request) =>
        r.send({
          agentId,
          messageId,
          request: payload,
          send: async () => {
            replays++;
            throw new Error('unexpected retry');
          },
        });
      await assert.rejects(retry(), /agent_request_outcome_unknown/);
      await assert.rejects(retry({ text: 'other' }), /agent_request_key_conflict/);
      const seen = dest
        .prepare('SELECT receipt FROM inbox WHERE id=? AND agent=? AND fingerprint=?')
        .all(messageId, agentId, fingerprint);
      const recovered = await client.track('paseo-test', messageId, { workspace: 'isolated' });
      assert.equal(recovered.id, job.id);
      const checkpoint = await recovered.recovery();
      assert.equal(checkpoint.state, 'running');
      ledger
        .prepare('INSERT INTO stops VALUES(?,?,?,?,?,?)')
        .run(stop_id, proc.pid, proc.signal, job.id, checkpoint.after, messageId);
      assert.equal(seen.length, messageId === 'accepted' ? 1 : 0);
      if (seen.length === 1) {
        ledger
          .prepare('INSERT INTO matches VALUES(?,?,?,?,?)')
          .run(job.id, checkpoint.after, stop_id, seen[0].receipt, 'applied');
        const evidence = ledger
          .prepare(
            'SELECT stop AS stop_id,receipt AS receipt_id,effect AS outcome FROM matches WHERE run=? AND cursor=?',
          )
          .get(job.id, checkpoint.after);
        await recovered.operation('send').resolve(grant, evidence);
        const again = await client.track('paseo-test', messageId, { workspace: 'isolated' });
        await again.operation('send').resolve(grant, evidence);
        assert.equal((await again.recovery()).after, String(Number(checkpoint.after) + 1));
        await r.complete({ agentId, messageId, fingerprint });
        await retry();
        await assert.rejects(retry({ text: 'changed' }), /agent_request_key_conflict/);
      } else {
        await assert.rejects(retry(), /agent_request_outcome_unknown/);
      }
      const final = await recovered.recovery();
      assert.equal(final.state, 'running');
      const op = recovered.operation('send');
      await assert.rejects(op.claim('v1'));
      const effect = await op.read();
      assert.equal(effect.state, seen.length ? 'applied' : 'active');
      if (!seen.length) await assert.rejects(recovered.finish());

      assert.equal(replays, 0);
      results.push({
        messageId,
        signal: proc.signal,
        initial: 'agent_request_outcome_unknown',
        recipientRows: seen.length,
        workflow: final.state,
        confirmedEffect: effect.state,
        after: final.after,
        originalRetry: seen.length ? 'acknowledged' : 'unknown',
        changedPayload: 'conflict',
        additionalDeliveries: replays,
      });
    } finally {
      close();
    }
  }
  console.log(
    JSON.stringify(
      {
        at: new Date(),
        paseo: JSON.parse(readFileSync(process.env.PASEO_SERVER + '/package.json', 'utf8')).version,
        node: process.version,
        results,
      },
      null,
      2,
    ),
  );
} finally {
  ledger.close();
  dest.close();
  await app?.close();
  await pool.end();
}
