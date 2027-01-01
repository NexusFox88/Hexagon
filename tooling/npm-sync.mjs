import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
export function sdkVersion(tag, version) {
  if (!stable.test(version)) throw Error('Expected a stable SDK version');
  if (tag && tag !== 'sdk-v' + version && !(tag.startsWith('v') && stable.test(tag.slice(1))))
    throw Error('Unexpected release tag or SDK version mismatch');
  return version;
}

const sri = bytes => 'sha512-' + createHash('sha512').update(bytes).digest('base64');

export function sameArchive(local, remote, expected) {
  if (sri(remote) !== expected) throw Error('Registry tarball integrity mismatch');
  const options = { maxOutputLength: 16 * 1024 * 1024 };
  return gunzipSync(local, options).equals(gunzipSync(remote, options));
}

export function decide(metadata, version, integrity) {
  if (metadata === null) return 'publish';
  if (metadata.name !== '@hexagon_ai/sdk' || !metadata.versions) throw Error('Invalid registry response');
  const existing = metadata.versions[version];
  if (existing) {
    if (existing.dist?.integrity !== integrity) throw Error('Published SDK bytes differ');
    return 'skip';
  }
  const latest = metadata['dist-tags']?.latest;
  if (!stable.test(latest)) throw Error('Cannot determine latest SDK version');
  const current = latest.split('.').map(BigInt);
  const next = version.split('.').map(BigInt);
  const i = current.findIndex((part, index) => part !== next[index]);
  if (i < 0 || next[i] < current[i]) throw Error('Refusing to move latest backwards');
  return 'publish';
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const pkg = JSON.parse(readFileSync('sdk/typescript/package.json', 'utf8'));
  const version = sdkVersion(process.env.RELEASE_TAG, pkg.version);
  if (process.argv[2] === 'version') console.log(version);
  else {
    const bytes = readFileSync('files/hexagon_ai-sdk-' + version + '.tgz');
    let integrity = sri(bytes);
    const response = await fetch('https://registry.npmjs.org/@hexagon_ai%2Fsdk', {
      redirect: 'error', signal: AbortSignal.timeout(20000),
    });
    if (!response.ok && response.status !== 404) throw Error('npm HTTP ' + response.status);
    const metadata = response.status === 404 ? null : await response.json();
    const dist = metadata?.versions?.[version]?.dist;
    // macOS and Linux can compress an identical tar stream differently.
    if (dist && dist.integrity !== integrity) {
      const url = new URL(dist.tarball);
      if (url.origin !== 'https://registry.npmjs.org') throw Error('Unexpected npm tarball host');
      const remote = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
      if (!remote.ok) throw Error('npm tarball HTTP ' + remote.status);
      if (sameArchive(bytes, Buffer.from(await remote.arrayBuffer()), dist.integrity)) {
        integrity = dist.integrity;
      }
    }
    console.log(decide(metadata, version, integrity));
  }
}
