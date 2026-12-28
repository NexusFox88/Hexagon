import { spawnSync } from 'node:child_process';
import { chmod, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'hexagon-first-use-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function invoke(...args: string[]) {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'tooling/boxlite.mjs', ...args], {
    env: { HOME: root, PATH: process.env.PATH, HEXAGON_PG_BIN: root, HEXAGON_DATA_DIR: root },
    encoding: 'utf8',
    timeout: 12000,
  });
  expect(result.status).toBe(1);
  return result.stderr;
}

it('does not accept key arguments, remote providers or unknown switches', async () => {
  expect(invoke('quickstart', '--sandbox', 'cloud', '--key', 'sensitive-fixture')).toContain('invalid_command');
  expect(await readdir(root)).toEqual([]);
});

it.skipIf(process.platform === 'win32')('refuses a workspace readable by other users', async () => {
  await chmod(root, 0o755);
  expect(invoke('doctor')).toContain('unsafe_workspace_permissions');
  expect(await readdir(root)).toEqual([]);
});

it.skipIf(process.platform === 'win32')(
  'reports an unusable database executable without echoing its stderr or allocating a VM',
  async () => {
    await writeFile(join(root, 'initdb'), '');
    await writeFile(join(root, 'postgres'), '#!/bin/sh\necho sensitive-fixture >&2\nexit 1\n', { mode: 0o700 });
    const stderr = invoke('doctor', '--sandbox', 'boxlite');
    expect(stderr).toContain('postgres_binary_unavailable');
    expect(stderr).not.toContain('sensitive-fixture');
    expect((await readdir(root)).sort()).toEqual(['initdb', 'postgres']);
  },
);
