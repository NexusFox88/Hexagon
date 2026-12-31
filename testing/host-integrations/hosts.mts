// Exercise real host distribution entry points against a disposable control plane.
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFileSync, mkdtempSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createServer } from '../../apps/control-plane/server.ts';
import { migrate } from '../../modules/storage/migrate.ts';
import { openDatabase } from '../../modules/storage/database.ts';
import { tokenDigest } from '../../modules/credentials/api-auth.ts';

const [work, cli, server, adapter] = process.argv.slice(2).map((x) => resolve(x));
const pool = openDatabase(process.env.TEST_DATABASE_URL!);
const app = createServer(pool);
const tenant = randomUUID(),
  token = randomUUID(),
  admin = randomUUID();
const run = promisify(execFile);
const dir = mkdtempSync(join(work, 'operator-'));
const cred = join(dir, 'client.json'),
  owner = join(dir, 'owner.json');
try {
  await migrate(pool);
  await pool.query('INSERT INTO tenants(id,name) VALUES ($1,$1)', [tenant]);
  for (const [role, key] of [
    ['application', token],
    ['owner', admin],
  ])
    await pool.query("INSERT INTO api_keys(digest,tenant_id,label,role) VALUES ($1,$2,'check',$3)", [
      tokenDigest(key),
      tenant,
      role,
    ]);
  const base = await app.listen({ host: '127.0.0.1', port: 0 });
  writeFileSync(cred, JSON.stringify({ base, token }), { mode: 0o600 });
  writeFileSync(owner, JSON.stringify({ base, token: admin }), { mode: 0o600 });
  for (const file of ['testing/host-integrations/fixture.mjs', 'examples/integrations/check.mjs'])
    copyFileSync(file, join(dir, file.split('/').at(-1)!));
  const checks = [
    ['paperclip.mjs', server, dir, adapter],
    ...(process.env.BOARD_TEST_DATABASE_URL ? [['board.mjs', dir, adapter]] : []),
    ['paseo.mjs', cli, dir, server, adapter],
    ['tools.mts', cred, join(dir, 'check.mjs')],
  ];
  for (const [script, ...args] of checks) {
    if (script === 'paseo.mjs')
      writeFileSync(
        join(dir, 'task.json'),
        JSON.stringify({
          task: randomUUID(),
          company: randomUUID(),
          agent: randomUUID(),
          round: randomUUID(),
          source: resolve('apps/console/runners.js'),
        }),
      );
    // Do not forward CI credentials, unrelated provider keys or the database URL to plugins.
    const { stdout } = await run(
      process.execPath,
      ['--import', 'tsx', 'testing/host-integrations/' + script, ...args],
      {
        timeout: 115000,
        env: {
          HOME: dir,
          PATH: process.env.PATH,
          USER: process.env.USER,
          NO_PROXY: '127.0.0.1',
          ...(script === 'board.mjs' ? { BOARD_TEST_DATABASE_URL: process.env.BOARD_TEST_DATABASE_URL } : {}),
        },
      },
    );
    console.log(
      stdout
        .split('\n')
        .filter((line) => /^(Paperclip board:|Paperclip:|Paseo original|MCP SDK)/.test(line))
        .join('\n'),
    );
  }
} finally {
  for (const p of [cred, owner]) if (existsSync(p)) unlinkSync(p);
  await app.close();
  await pool.end();
}
