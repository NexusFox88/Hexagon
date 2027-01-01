import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { decide, sdkVersion, sameArchive } from '../tooling/npm-sync.mjs';

const metadata = {
  name: '@hexagon_ai/sdk',
  'dist-tags': { latest: '0.3.0' },
  versions: { '0.3.0': { dist: { integrity: 'sha512-ok' } } },
};
test('stable SDK, product and manual releases use the SDK version', () => {
  for (const tag of ['sdk-v0.3.0', 'v0.1.2', '']) assert.equal(sdkVersion(tag, '0.3.0'), '0.3.0');
  for (const tag of ['sdk-v0.4.0', 'v0.1.2-rc.1', 'v01.2.3', 'other']) {
    assert.throws(() => sdkVersion(tag, '0.3.0'));
  }
  assert.throws(() => sdkVersion('', '1.0.0-beta'));
});
test('new SDK versions publish and identical retries skip', () => {
  assert.equal(decide(null, '0.3.0', 'sha512-ok'), 'publish');
  assert.equal(decide(metadata, '0.10.0', 'sha512-new'), 'publish');
  assert.equal(decide(metadata, '0.3.0', 'sha512-ok'), 'skip');
});
test('conflicts, invalid responses and latest downgrades fail closed', () => {
  assert.throws(() => decide(metadata, '0.3.0', 'sha512-other'));
  assert.throws(() => decide(metadata, '0.2.9', 'sha512-old'));
  assert.throws(() => decide({}, '0.4.0', 'sha512-new'));
});

test('gzip differences are allowed only for authenticated, identical tar streams', () => {
  const body = 'SDK'.repeat(2000);
  const remote = gzipSync(body, {level: 1});
  const local = gzipSync(body, {level: 9});
  const integrity = 'sha512-' + createHash('sha512').update(remote).digest('base64');
  assert.notDeepEqual(local, remote);
  assert.equal(sameArchive(local, remote, integrity), true);
  assert.equal(sameArchive(gzipSync('changed'), remote, integrity), false);
  assert.throws(() => sameArchive(local, remote, 'sha512-invalid'));
});
