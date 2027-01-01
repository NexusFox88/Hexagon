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
  const latest = metadata['dist-tags']?.latest;
  if (!stable.test(latest) || !metadata.versions[latest]) throw Error('Cannot determine latest SDK version');
  const current = latest.split('.').map(BigInt);
  const next = version.split('.').map(BigInt);
  const i = current.findIndex((part, index) => part !== next[index]);
  const existing = metadata.versions[version];
  if (existing) {
    if (existing.dist?.integrity !== integrity) throw Error('Published SDK bytes differ');
    if (existing.deprecated) throw Error('Published SDK is deprecated');
    if (i >= 0 && next[i] > current[i]) throw Error('Published version is missing the latest tag');
    return 'skip';
  }
  if (i < 0 || next[i] < current[i]) throw Error('Refusing to move latest backwards');
  return 'publish';
}

export async function registryDecision(version, bytes) {
  let integrity = sri(bytes);
  const response = await fetch('https://registry.npmjs.org/@hexagon_ai%2Fsdk', {
    redirect: 'error', signal: AbortSignal.timeout(20000),
  });
  if (!response.ok && response.status !== 404) throw Error('npm HTTP ' + response.status);
  const metadata = response.status === 404 ? null : await response.json();
  if (metadata === null && response.status !== 404) throw Error('Invalid registry response');
  const dist = metadata?.versions?.[version]?.dist;
  if (dist && dist.integrity !== integrity) {
    const url = new URL(dist.tarball);
    if (url.origin !== 'https://registry.npmjs.org') throw Error('Unexpected npm tarball host');
    const remote = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) });
    if (!remote.ok) throw Error('npm tarball HTTP ' + remote.status);
    if (sameArchive(bytes, Buffer.from(await remote.arrayBuffer()), dist.integrity)) {
      integrity = dist.integrity;
    }
  }
  return decide(metadata, version, integrity);
}

// The upload may have succeeded even if its acknowledgment was lost. Only poll reads.
export async function confirmPublished(check, sleep = ms => new Promise(resolve => setTimeout(resolve, ms))) {
  for (const delay of [0, 1, 2, 4, 8, 16, 30, 30, 30, 30, 30]) {
    await sleep(delay * 1000);
    try {
      if (await check() === 'skip') return;
    } catch (error) {
      if (!/^(npm HTTP (429|5..)|fetch failed|Published version is missing the latest tag)$/.test(error.message)
        && error.name !== 'TimeoutError') throw error;
    }
  }
  throw Error('Registry integrity could not be confirmed');
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const pkg = JSON.parse(readFileSync('sdk/typescript/package.json', 'utf8'));
  const version = sdkVersion(process.env.RELEASE_TAG, pkg.version);
  if (process.argv[2] === 'version') console.log(version);
  else {
    const bytes = readFileSync(resolve(process.argv[3] ?? 'files', 'hexagon_ai-sdk-' + version + '.tgz'));
    const check = () => registryDecision(version, bytes);
    if (process.argv[2] === 'verify') await confirmPublished(check);
    else console.log(await check());
  }
}
