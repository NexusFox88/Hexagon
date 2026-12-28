// Assemble the offline variant. Never copy a workspace, sample journals or provider configuration.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, copyFile, cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const platform = process.platform,
  arch = process.arch;
if (!((platform === 'darwin' && arch === 'arm64') || (platform === 'linux' && ['x64', 'arm64'].includes(arch))))
  throw Error('unsupported_release_platform');
const target = resolve(process.argv[2] ?? `.local/releases/hexagon-${platform}-${arch}`);
const guest = resolve(process.env.HEXAGON_BOXLITE_IMAGE ?? '.local/boxlite-image');
const cache = resolve(process.env.HEXAGON_IMAGE_BUILD_DIR ?? '.local/boxlite-build');
const machine = platform + '-' + arch;
const nodePackage = (platform === 'darwin' ? 'node-bin-' : 'node-') + machine;
const dbPackage = '@embedded-postgres/' + machine;
const npm = (args, cwd) => execFileSync('npm', args, { cwd, stdio: 'inherit' });
async function install(folder, dependency, version) {
  const cwd = join(cache, folder);
  await mkdir(cwd, { recursive: true });
  const destination = join(cwd, 'node_modules', dependency);
  if (!(await stat(join(destination, 'package.json')).catch(() => null))) {
    await writeFile(join(cwd, 'package.json'), '{"private":true}');
    npm(
      ['install', '--ignore-scripts', '--save-exact', '--no-audit', '--no-fund', dependency + '@' + version],
      cwd,
    );
  }
  const pkg = JSON.parse(await readFile(join(destination, 'package.json'), 'utf8'));
  if (pkg.version.replace(/^v/, '') !== version) throw Error('native_component_version_mismatch');
  return destination;
}
async function checksum(file) {
  const sha = createHash('sha256');
  for await (const chunk of createReadStream(file)) sha.update(chunk);
  return sha.digest('hex');
}
await stat(join(guest, 'oci-layout'));
const node = await install('host', nodePackage, '24.8.0');
const pg = await install('pg', dbPackage, '17.10.0-beta.17');
if (await stat(join(pg, 'native/pg-symlinks.json')).catch(() => null))
  execFileSync(process.execPath, ['scripts/hydrate-symlinks.js'], { cwd: pg });
await mkdir(resolve(target, '..'), { recursive: true });
npm(['run', 'build:local', '--', target], process.cwd());
npm(['ci', '--omit=dev', '--no-audit', '--no-fund', '--prefer-offline'], target);
await mkdir(join(target, 'bin'));
await copyFile(join(node, 'bin/node'), join(target, 'bin/node'));
await copyFile('hexagon', join(target, 'hexagon'));
await chmod(join(target, 'hexagon'), 0o755);
for (const f of ['boxlite.mjs', 'boxlite-postgres.mjs']) await copyFile('tooling/' + f, join(target, 'tooling', f));
await cp(join(pg, 'native'), join(target, 'postgres'), { recursive: true, verbatimSymlinks: true });
await cp(guest, join(target, 'guest'), { recursive: true });
await writeFile(join(target, 'README.md'), [
  '# Hexagon on this computer',
  '',
  'Run `./hexagon` in this directory and open Sessions to review code.',
  'The guest can read your dedicated model key after approval. Model calls can incur charges.',
  'The private workspace and exported files survive `./hexagon stop`.',
  '',
  'See [setup, permissions and recovery](docs/boxlite.md) or [operator instructions](docs/local-installation.md).',
  '',
].join('\n'));
await mkdir(join(target, 'notices'));
for (const [name, component] of [
  ['node', node],
  ['postgres', pg],
]) {
  for (const file of await readdir(component))
    if (/^(license|notice|copyright)/i.test(file))
      await copyFile(join(component, file), join(target, 'notices', name + '-' + file));
}
const nodeBin = join(target, 'bin/node');
execFileSync(nodeBin, ['--version']);
execFileSync(join(target, 'postgres/bin/postgres'), ['--version']);
execFileSync(
  nodeBin,
  ['--input-type=module', '-e', "import {getNativeModule} from '@boxlite-ai/boxlite';getNativeModule()"],
  { cwd: target },
);
const sbom = JSON.parse(await readFile('package-lock.json', 'utf8'));
const embedded = [
  { name: nodePackage, version: '24.8.0' },
  { name: dbPackage, version: '17.10.0-beta.17' },
];
for (const [key, value] of Object.entries(sbom.packages)) {
  if (!key || value.dev || !(await stat(join(target, key)).catch(() => null))) continue;
  embedded.push({
    name: key.split('node_modules/').at(-1),
    version: value.version,
    license: value.license,
    integrity: value.integrity,
  });
}
const stage = resolve('tooling/boxlite-guest/package-lock.json');
if (await stat(stage).catch(() => null)) await copyFile(stage, join(target, 'notices/guest-lock.json'));
await writeFile(
  join(target, 'components.json'),
  JSON.stringify(
    { machine, embedded, guest: JSON.parse(await readFile(join(guest, 'index.json'), 'utf8')) },
    null,
    2,
  ),
);
execFileSync('tar', ['-czf', target + '.tar.gz', '-C', target, '.'], {
  env: { ...process.env, COPYFILE_DISABLE: '1' },
});
const digest = await checksum(target + '.tar.gz');
await writeFile(target + '.tar.gz.sha256', digest + '  ' + target.split('/').at(-1) + '.tar.gz\n');
console.log(
  JSON.stringify({ target, bytes: (await stat(target + '.tar.gz')).size, sha256: digest, publicRelease: false }),
);
