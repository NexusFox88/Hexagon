import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createServer } from '../../apps/control-plane/server.ts';
import { migrate } from '../../modules/storage/migrate.ts';
import { openDatabase } from '../../modules/storage/database.ts';
import { tokenDigest } from '../../modules/credentials/api-auth.ts';
const db = openDatabase(process.env.TEST_DATABASE_URL!);
await migrate(db);
const tenant = randomUUID(),
  root = process.argv[2];
await db.query('INSERT INTO tenants(id,name) VALUES ($1,$1)', [tenant]);
const app = createServer(db);
const base = await app.listen({ host: '127.0.0.1', port: 0 });
for (const [name, role] of [
  ['owner', 'owner'],
  ['client', 'application'],
]) {
  const token = randomUUID();
  await db.query("INSERT INTO api_keys(digest,tenant_id,label,role) VALUES ($1,$2,'trial',$3)", [
    tokenDigest(token),
    tenant,
    role,
  ]);
  writeFileSync(root + '/' + name + '.json', JSON.stringify({ base, token }), { mode: 0o600 });
}
