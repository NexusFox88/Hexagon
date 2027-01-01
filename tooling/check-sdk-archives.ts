import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { publicBlockers } from './release-audit.js';

const folder = process.argv[2];
if (!folder) throw new Error('sdk_archive_directory_required');
const blockers = await publicBlockers(resolve('.'), 'github_sdk_archives');
if (blockers.length) throw new Error(blockers.join(', '));
const {version} = JSON.parse(await readFile('sdk/typescript/package.json', 'utf8'));
const tag = 'sdk-v' + version;
const expected = await readFile(`sdk/release/${version}.sha256`, 'utf8');
const candidate = process.argv[3] === '--candidate';
const commit = execFileSync('git', ['rev-parse', '--verify', candidate ? 'HEAD' : `refs/tags/${tag}^{commit}`], {
  encoding: 'utf8',
}).trim();
execFileSync('git', ['merge-base', '--is-ancestor', commit, 'HEAD']);
// Later changes on main must neither invalidate a reviewed release nor replace its source.
await mkdir('.local', {recursive: true});
const source = await mkdtemp('.local/sdk-review-');
try {
  const tree = execFileSync('git', ['archive', commit, 'sdk/typescript', 'sdk/python', 'LICENSE'],
    {maxBuffer: 16 * 1024 * 1024});
  execFileSync('tar', ['-xf', '-', '-C', source], {input: tree});
  execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', source + '/sdk/typescript']);
  const actual = execFileSync('python3', ['testing/sdk_release/audit.py', resolve(folder), resolve(source)], {
    encoding: 'utf8',
  });
  if (actual !== expected) throw new Error('unreviewed_sdk_archive');
} finally {
  await rm(source, {recursive: true, force: true});
}
const installGuide = await readFile('docs/agent-sdk.md', 'utf8');
if (!installGuide.includes(`python -m pip install hexagon-agent-sdk==${version}`))
  throw new Error('stale_python_install_guide');
if (!installGuide.includes(`npm install @hexagon_ai/sdk@${version}`))
  throw new Error('stale_npm_install_guide');
for (const line of expected.trim().split('\n')) {
  const [digest, name] = line.split(/\s+/);
  if (!name || name.endsWith('.tar.gz')) continue;
  const fragment = name.endsWith('.whl') ? '#sha256=' + digest : '';
  if (!installGuide.includes(`/releases/download/${tag}/` + name + fragment))
    throw new Error('stale_sdk_install_guide');
}
console.log(`Verified all three SDK assets for ${tag} at ${commit}`);
