import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BoxLiteConnector, boxliteConnection, verifyGuestImage } from './boxlite.js';
import { createSandboxConnector, sandboxConnections } from './registry.js';
import { Connections } from '../../modules/connections/connections.js';
import type { SandboxRequest } from '../../modules/sandboxes/connector.js';

const scope = { tenant: 'alice', session: 'example' };
const input = { kind: 'sandbox' as const, name: 'This computer', provider: 'boxlite' };
const request: SandboxRequest = {
  operation_id: 'operation',
  session_id: scope.session,
  timeout_seconds: 60,
  network: { mode: 'unrestricted', allowed_hosts: [] },
};
afterEach(() => vi.unstubAllEnvs());

describe('local sandbox boundary without native dependencies', () => {
  it('keeps BoxLite out of the cloud catalog and refuses hosted provisioning', async () => {
    vi.stubEnv('HEXAGON_DEPLOYMENT_MODE', 'hosted');
    expect(sandboxConnections.some((c) => c.provider === 'boxlite')).toBe(false);
    expect(() => createSandboxConnector('boxlite', {}, '', scope)).toThrow('boxlite_local_only');
    await expect(boxliteConnection.validate({}, '')).rejects.toMatchObject({ code: 'boxlite_local_only' });
  });
  it('refuses a missing scope, credentials and overrides before any external call', async () => {
    const connections = new Connections(null!, null!, [boxliteConnection]);
    expect(() => createSandboxConnector('boxlite', {}, '')).toThrow('boxlite_scope_required');
    expect(() => new BoxLiteConnector({}, 'invalid', scope)).toThrow('boxlite_invalid_scope');
    for (const patch of [{ credential: 'invalid' }, { secret_id: randomUUID() }])
      await expect(connections.create('alice', { ...input, ...patch })).rejects.toMatchObject({
        code: 'boxlite_no_credential',
      });
    for (const config of [
      { mounts: ['/'] },
      { context: 'remote' },
      { homeDir: '/tmp' },
      { token: 'invalid' },
      { rootfsPath: '/' },
      { network: 'host' },
    ])
      expect(boxliteConnection.config.safeParse(config).success).toBe(false);
    expect(boxliteConnection.capabilities).not.toContain('native_credential_auth');
  });
  it('rejects unbound resources, arbitrary images and unenforceable network policies', async () => {
    const connector = new BoxLiteConnector({}, '', scope);
    for (const patch of [
      { session_id: 'other' },
      { image: { reference: 'untrusted' } },
      { network: { mode: 'allowlist' as const, allowed_hosts: ['example.org'] } },
    ])
      await expect(connector.create({ ...request, ...patch })).rejects.toMatchObject({
        code: 'boxlite_invalid_configuration',
      });
    await expect(connector.preview('unknown', 0)).rejects.toThrow('boxlite_invalid_port');
  });
  it('verifies the architecture, pinned descriptor, manifest and every image layer', async () => {
    const root = await mkdtemp(join(tmpdir(), 'hexagon-image-'));
    try {
      const blobs = join(root, 'blobs/sha256');
      await mkdir(blobs, { recursive: true });
      async function put(body: string) {
        const id = createHash('sha256').update(body).digest('hex');
        await writeFile(join(blobs, id), body);
        return { digest: 'sha256:' + id, size: Buffer.byteLength(body) };
      }
      const layer = await put('pi');
      const entry = await put(JSON.stringify({ config: await put('{}'), layers: [layer] }));
      const platform = { os: 'linux', architecture: process.arch === 'x64' ? 'amd64' : 'arm64' };
      const index = () =>
        writeFile(join(root, 'index.json'), JSON.stringify({ manifests: [{ ...entry, platform }] }));
      await index();
      expect(await verifyGuestImage(root, entry.digest)).toBe(entry.digest);
      await expect(verifyGuestImage(root, 'sha256:unexpected')).rejects.toThrow('guest_image_mismatch');
      platform.os = 'foreign';
      await index();
      await expect(verifyGuestImage(root)).rejects.toThrow('guest_image_mismatch');
      platform.os = 'linux';
      await index();
      await writeFile(join(blobs, layer.digest.slice(7)), 'xx');
      await expect(verifyGuestImage(root)).rejects.toThrow('guest_blob_corrupt');
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
