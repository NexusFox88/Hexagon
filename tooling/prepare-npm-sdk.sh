#!/usr/bin/env bash
# Run from the repository root with the directory containing the GitHub SDK archive.
set -euo pipefail
out=$(cd "${1:?Provide an archive directory}" && pwd)
version=$(node tooling/npm-sync.mjs version)
archive="hexagon-agent-sdk-$version.tgz"
grep -F "  $archive" "sdk/release/$version.sha256" | (cd "$out" && shasum -a 256 -c -)
review="$PWD/sdk/release/npm-$version.tar.sha256"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# Restore the reviewed file modes consistently inside the private work directory.
umask 022
tar -xzf "$out/$archive" -C "$work"
cd "$work/package"
SDK_VERSION="$version" node --input-type=module <<'JS'
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
assert.equal(pkg.name, 'hexagon-agent-sdk');
assert.equal(pkg.version, process.env.SDK_VERSION);
assert.deepEqual(pkg.publishConfig, {registry: 'https://registry.npmjs.org/', access: 'public'});
assert.equal(pkg.repository.url, 'git+https://github.com/NexusFox88/Hexagon.git');
assert.equal(pkg.license, 'Apache-2.0');
assert.deepEqual(pkg.files, ['dist/*.js', 'dist/*.d.ts']);
for (const field of ['dependencies', 'bundledDependencies', 'bundleDependencies', 'optionalDependencies', 'peerDependencies', 'bin']) {
  assert.equal(pkg[field], undefined, 'Review new npm package field: ' + field);
}
pkg.name = '@hexagon_ai/sdk';
delete pkg.scripts;
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
const readme = readFileSync('README.md', 'utf8');
writeFileSync('README.md', readme.replaceAll('hexagon-agent-sdk', pkg.name));
JS
npm pack --ignore-scripts --silent
file="hexagon_ai-sdk-$version.tgz"
mkdir ../consumer
mv "$file" ../consumer/
cd ../consumer
gzip -dc "$file" > "${file%.tgz}.tar"
if [[ ${2:-} == --review ]]; then
  # Print a candidate for review without changing any checked-in approval.
  shasum -a 256 "${file%.tgz}.tar"
  exit 0
fi
shasum -a 256 -c "$review"
echo '{"private":true}' > package.json
npm install --offline --no-audit --no-fund --ignore-scripts "./$file"
diff -r ../package/dist node_modules/@hexagon_ai/sdk/dist
cmp ../package/LICENSE node_modules/@hexagon_ai/sdk/LICENSE
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { Hexagon } from '@hexagon_ai/sdk';
import { mobileTimeline } from '@hexagon_ai/sdk/mobile';
assert.equal(typeof Hexagon, 'function');
assert.equal(typeof mobileTimeline, 'function');
JS
shasum -a 256 "$file"
mv "$file" "$out/"
