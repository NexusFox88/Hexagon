import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomBytes, createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rm, lstat, rename, access } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import pg from 'pg';
const run = promisify(execFile);
export const exists = (file) =>
  access(file).then(
    () => true,
    () => false,
  );
export const load = async (file) => JSON.parse(await readFile(file, 'utf8'));
export async function store(file, record) {
  const tmp = file + '.' + randomBytes(8).toString('hex');
  await writeFile(tmp, JSON.stringify(record, null, 2), { mode: 0o600, flag: 'wx' });
  await rename(tmp, file);
}

export async function privateDirectory(path) {
  await mkdir(path, { mode: 0o700, recursive: true });
  const s = await lstat(path);
  if (!s.isDirectory() || s.uid !== process.getuid() || s.mode & 0o077) throw Error('unsafe_workspace_permissions');
}

export async function freePort(preferred) {
  const server = createServer();
  return await new Promise((ok, fail) => {
    server.once('error', (err) => {
      if (preferred && err.code === 'EADDRINUSE') ok(freePort(0));
      else fail(err);
    });
    server.listen(preferred, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => ok(port));
    });
  });
}

// The dedicated database never listens on the network. No inherited DATABASE_URL.
export async function privateDatabase(data, bin, action = 'start') {
  await privateDirectory(data);
  const cluster = join(data, 'postgres');
  const meta = join(data, 'postgres.json');
  const digest = createHash('sha256').update(resolve(data)).digest('hex').slice(0, 20);
  const socket = '/tmp/hexagon-pg-' + process.getuid() + '-' + digest;
  const port = 55432;
  const env = { PATH: '/usr/bin:/bin', LC_ALL: 'C', LANG: 'C', HOME: data };
  async function ctl(...args) {
    return run(join(bin, 'pg_ctl'), ['-D', cluster, ...args], { env, timeout: 40000 });
  }
  const existing = await exists(cluster);
  if (!existing && action === 'stop') return;
  if (!existing && ((await exists(join(data, 'owner.json'))) || (await exists(join(data, 'master.key')))))
    throw Error('workspace_database_missing');
  if (existing && (!(await exists(meta)) || !(await lstat(cluster)).isDirectory()))
    throw Error('unmanaged_database');
  if (!(await exists(meta))) await store(meta, { password: randomBytes(32).toString('hex'), format: 1 });
  const identity = await load(meta);
  if (identity.format !== 1 || !/^[0-9a-f]{64}$/.test(identity.password)) throw Error('invalid_database_identity');
  await privateDirectory(socket);
  if (!existing) {
    const tmp = cluster + '.init-' + randomBytes(6).toString('hex');
    const pwfile = tmp + '.pw';
    try {
      await writeFile(pwfile, identity.password + '\n', { mode: 0o600, flag: 'wx' });
      await run(
        join(bin, 'initdb'),
        [
          '-D',
          tmp,
          '-U',
          'hexagon',
          '-E',
          'UTF8',
          '--locale=C',
          '--auth-host=reject',
          '--auth-local=scram-sha-256',
          '--pwfile=' + pwfile,
        ],
        { env, timeout: 45000 },
      );
      await writeFile(
        join(tmp, 'postgresql.auto.conf'),
        `listen_addresses = ''\nunix_socket_directories = '${socket}'\nunix_socket_permissions = 0700\nport = ${port}\n`,
        { mode: 0o600 },
      );
      await rename(tmp, cluster);
    } finally {
      await rm(pwfile, { force: true });
      await rm(tmp, { recursive: true, force: true });
    }
  }
  const running = await ctl('status').then(
    () => true,
    (error) => {
      if (error.code === 3) return false;
      throw error;
    },
  );
  if (!running && action === 'stop') return;
  if (!running) await ctl('-w', '-t', '30', '-l', join(data, 'postgres.log'), 'start');
  const url = `postgresql://hexagon:${identity.password}@localhost:${port}/postgres?host=${encodeURIComponent(socket)}`;
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 4000 });
  try {
    await client.connect();
    const check = await client.query(
      "SELECT current_setting('data_directory') AS dir,current_setting('listen_addresses') AS listen",
    );
    if (check.rows[0].dir !== cluster || check.rows[0].listen !== '') throw Error('database_identity_mismatch');
  } finally {
    await client.end();
  }
  if (action === 'stop') await ctl('-w', '-t', '30', '-m', 'fast', 'stop');
  return url;
}
