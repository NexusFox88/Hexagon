// Loaded only by the source CLI. Keep the optional database out of SDK installs.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { chmod, copyFile, mkdtemp, rename, rm } from 'node:fs/promises';
import { exists, load, privateDirectory } from '../boxlite-postgres.mjs';

const run = promisify(execFile);

export async function databaseTools(data, stage) {
  const platform = process.platform + '-' + process.arch;
  const name = '@embedded-postgres/' + platform;
  const lock = await load(new URL('./package-lock.json', import.meta.url));
  const pkg = lock.packages['node_modules/' + name];
  if (!pkg) throw Error('workspace_platform');
  const target = join(data, 'tools-' + platform + '-' + pkg.version);
  if (!(await exists(target))) {
    stage('Installing PostgreSQL for this workspace');
    const temp = await mkdtemp(join(data, '.tools-'));
    try {
      for (const file of ['package.json', 'package-lock.json'])
        await copyFile(new URL(file, import.meta.url), join(temp, file));
      const env = { HOME: homedir(), PATH: process.env.PATH };
      for (const key of ['HTTPS_PROXY', 'HTTP_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS', 'npm_config_cache'])
        if (process.env[key]) env[key] = process.env[key];
      await run(process.execPath, [
        process.env.npm_execpath, 'ci', '--include=optional', '--ignore-scripts', '--no-fund', '--no-audit',
        '--fetch-retries=2', '--registry=https://registry.npmjs.org',
      ], { cwd: temp, env, timeout: 180000 });
      const source = join(temp, 'node_modules', name);
      const installed = await load(join(source, 'package.json'));
      if (installed.name !== name || installed.version !== pkg.version) throw Error('wrong_package');
      if (await exists(join(source, 'native/pg-symlinks.json')))
        await run(process.execPath, ['scripts/hydrate-symlinks.js'], { cwd: source, env, timeout: 15000 });
      await run(join(source, 'native/bin/postgres'), ['--version'], { env, timeout: 45000 });
      await chmod(source, 0o700);
      await rename(source, target);
    } catch {
      throw Error('workspace_install_failed');
    } finally {
      await rm(temp, { force: true, recursive: true });
    }
  }
  await privateDirectory(target);
  return join(target, 'native/bin');
}
