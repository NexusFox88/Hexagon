import { createHash } from 'node:crypto';
import { access, mkdir, readFile, statfs } from 'node:fs/promises';
import { constants, createReadStream } from 'node:fs';
import { hostname, totalmem } from 'node:os';
import { join, resolve } from 'node:path';
import { SocketAddress } from 'node:net';
import { execFileSync } from 'node:child_process';
import type { Boxlite, JsBoxInfo } from '@boxlite-ai/boxlite';
import { z } from 'zod';
import type { ConnectionAdapter } from '../../modules/connections/connections.js';
import { SandboxCreationRejected } from '../../modules/sandboxes/connector.js';
import type { SandboxConnector, SandboxRequest, SandboxResource } from '../../modules/sandboxes/connector.js';
import { ExecutionError } from '../../modules/execution/runs.js';

export interface LocalScope {
  tenant: string;
  session: string;
}
const config = z.object({}).strict();
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const localHome = () => resolve(process.env.HEXAGON_DATA_DIR ?? '.local/control-plane', 'boxlite');
export const localImage = () => resolve(process.env.HEXAGON_BOXLITE_IMAGE ?? '.local/boxlite-image');

export function ensureLocalHost() {
  if ((process.env.HEXAGON_DEPLOYMENT_MODE ?? 'local') !== 'local')
    throw new ExecutionError('boxlite_local_only', 403);
}
function supportedPlatform() {
  if (process.platform === 'darwin' && process.arch === 'arm64') {
    if (execFileSync('/usr/sbin/sysctl', ['-n', 'kern.hv_support'], { encoding: 'utf8' }).trim() !== '1')
      throw new ExecutionError('boxlite_virtualization_unavailable', 409);
  } else if (process.platform !== 'linux' || !['arm64', 'x64'].includes(process.arch)) {
    throw new ExecutionError('boxlite_platform_unsupported', 409);
  }
}
let pendingCreates = 0;
let localRuntime: Promise<Boxlite> | undefined;
let boundHome: string | undefined;
async function engine() {
  ensureLocalHost();
  const home = localHome();
  if (boundHome && boundHome !== home) throw new ExecutionError('boxlite_workspace_changed', 409);
  if (!localRuntime) {
    boundHome = home;
    localRuntime = (async () => {
      await mkdir(home, { recursive: true, mode: 0o700 });
      const { JsBoxlite } = await import('@boxlite-ai/boxlite');
      return new JsBoxlite({ homeDir: home });
    })().catch(() => {
      localRuntime = undefined;
      throw new ExecutionError('boxlite_engine_unavailable', 409);
    });
  }
  return localRuntime;
}
export async function verifyGuestImage(image: string, expectedDigest?: string) {
  const index = JSON.parse(await readFile(join(image, 'index.json'), 'utf8'));
  const entry = index.manifests[0];
  if (
    index.manifests.length !== 1 ||
    entry.platform.os !== 'linux' ||
    entry.platform.architecture !== (process.arch === 'x64' ? 'amd64' : 'arm64') ||
    (expectedDigest && entry.digest !== expectedDigest)
  )
    throw Error('guest_image_mismatch');
  async function verify(blob: { digest: string; size: number }) {
    if (!/^sha256:[\da-f]{64}$/.test(blob.digest)) throw Error('guest_invalid_digest');
    const file = join(image, 'blobs/sha256', blob.digest.slice(7));
    const digest = createHash('sha256');
    let size = 0;
    for await (const buffer of createReadStream(file)) {
      digest.update(buffer);
      size += buffer.length;
    }
    if (size !== blob.size || 'sha256:' + digest.digest('hex') !== blob.digest) throw Error('guest_blob_corrupt');
    return file;
  }
  const manifest = JSON.parse(await readFile(await verify(entry), 'utf8'));
  if (!manifest.layers.length) throw Error('guest_missing_layer');
  for (const blob of [manifest.config, ...manifest.layers]) await verify(blob);
  return entry.digest as string;
}
export async function checkBoxLite() {
  ensureLocalHost();
  supportedPlatform();
  if (totalmem() < 2 * 1024 ** 3) throw new ExecutionError('boxlite_memory', 409);
  if (process.platform === 'linux') {
    await access('/dev/kvm', constants.R_OK | constants.W_OK).catch(() => {
      throw new ExecutionError('boxlite_kvm_unavailable', 409);
    });
  }
  const image = localImage();
  try {
    await verifyGuestImage(image, process.env.HEXAGON_BOXLITE_DIGEST);
  } catch {
    throw new ExecutionError('boxlite_image_unavailable', 409);
  }
  await mkdir(localHome(), { recursive: true, mode: 0o700 });
  const disk = await statfs(localHome());
  if (disk.bavail * disk.bsize < 2 * 1024 ** 3) throw new ExecutionError('boxlite_disk_space', 409);
  await import('@boxlite-ai/boxlite')
    .then((m) => m.getNativeModule())
    .catch(() => {
      throw new ExecutionError('boxlite_engine_unavailable', 409);
    });
}
export const boxliteConnection: ConnectionAdapter = {
  kind: 'sandbox',
  provider: 'boxlite',
  config,
  capabilities: ['files', 'commands', 'preview', 'local_microvm'],
  async validate(settings, credential) {
    config.parse(settings);
    if (credential) throw new ExecutionError('boxlite_no_credential', 400);
    await checkBoxLite();
    await engine();
    return { operations: ['local_microvm', 'files', 'commands', 'preview'] };
  },
};

function resource(info: JsBoxInfo): SandboxResource {
  return {
    id: info.id,
    state: info.state.running ? 'running' : info.state.status,
    memory_mb: info.memoryMib,
    expiry_enforcement: 'control_plane',
  };
}

// Scope is set by the lifecycle transaction. No user-supplied box names, mounts or remote contexts.
export class BoxLiteConnector implements SandboxConnector {
  readonly piBundle = '/opt/hexagon-pi/node_modules';
  readonly expiry = 'control_plane' as const;
  private readonly prefix: string;
  constructor(
    settings: Record<string, unknown>,
    credential: string,
    private scope: LocalScope,
  ) {
    ensureLocalHost();
    config.parse(settings);
    if (credential || !scope?.tenant || !scope.session) throw new ExecutionError('boxlite_invalid_scope', 403);
    this.prefix =
      'hx-' + hash(JSON.stringify([hostname(), localHome(), scope.tenant, scope.session])).slice(0, 24) + '-';
  }
  async preflight() {
    await checkBoxLite();
    await engine();
  }
  private name(operation: string) {
    return this.prefix + hash(operation).slice(0, 24);
  }
  private async owned(id: string) {
    const info = await (await engine()).getInfo(id);
    if (info && (info.id !== id || !info.name?.startsWith(this.prefix)))
      throw new ExecutionError('sandbox_not_found', 404);
    return info;
  }
  private async box(id: string) {
    const info = await this.owned(id);
    if (!info?.state.running) throw new ExecutionError('sandbox_not_running', 409);
    const box = await (await engine()).get(id);
    if (!box || box.id !== id || box.name !== info.name) throw new ExecutionError('sandbox_not_found', 404);
    return box;
  }
  async create(request: SandboxRequest) {
    if (
      request.session_id !== this.scope.session ||
      request.image ||
      request.prepared_image ||
      request.network.mode !== 'unrestricted'
    )
      throw new ExecutionError('boxlite_invalid_configuration', 400);
    const runtime = await engine();
    pendingCreates++;
    const box = await (async () => {
      try {
        const existing = await runtime.listInfo();
        if (existing.length + pendingCreates > 4) throw new SandboxCreationRejected();
        return await runtime.create(
          {
            rootfsPath: localImage(),
            cpus: 2,
            memoryMib: 1024,
            autoRemove: false,
            detach: true,
            entrypoint: ['sleep'],
            cmd: ['infinity'],
          },
          this.name(request.operation_id),
        );
      } finally {
        pendingCreates--;
      }
    })();
    await request.record?.(box.id, request.operation_id);
    await box.start();
    return resource(await box.info());
  }
  async inspect(id: string) {
    const info = await this.owned(id);
    return info ? resource(info) : null;
  }
  async findByOperation(operation: string) {
    const name = this.name(operation);
    const info = await (await engine()).getInfo(name);
    if (info && info.name !== name) throw new ExecutionError('sandbox_not_found', 404);
    return info ? [resource(info)] : [];
  }
  async destroy(id: string) {
    if (await this.owned(id)) await (await engine()).remove(id, true);
    if (await this.owned(id)) throw new ExecutionError('sandbox_deletion_unconfirmed', 409);
  }
  async execute(id: string, command: string, options?: { background?: boolean; timeout_seconds?: number }) {
    const box = await this.box(id);
    if (options?.background) {
      // The native execution belongs to the detached VM and can outlive this client.
      await box.exec('/bin/sh', ['-c', command], null, false, null, options.timeout_seconds);
      return { stdout: '', stderr: '', exit_code: null };
    }
    const r = await box.execSync('/bin/sh', ['-c', command], null, null, options?.timeout_seconds ?? 60);
    if (r.stderrTruncated || r.stdoutTruncated) throw Error('boxlite_output_limit');
    return { stdout: r.stdout, stderr: r.stderr, exit_code: r.exitCode };
  }
  async write(id: string, path: string, bytes: Uint8Array) {
    if (bytes.byteLength > 24 * 1024 * 1024) throw Error('boxlite_file_limit');
    const box = await this.box(id);
    const process = await box.exec(
      'python3',
      ['-c', writeFile, path, String(bytes.byteLength)],
      null,
      false,
      null,
      60,
    );
    const stdin = await process.stdin();
    try {
      for (let i = 0; i < bytes.length; i += 65536) await stdin.write(Buffer.from(bytes.subarray(i, i + 65536)));
    } finally {
      await stdin.close();
    }
    if ((await process.wait()).exitCode !== 0) throw Error('boxlite_write_failed');
  }
  async read(id: string, path: string) {
    const r = await (await this.box(id)).execSync('python3', ['-c', readGuest, path], null, null, 60);
    if (r.exitCode || r.stdoutTruncated) throw Error('boxlite_read_failed');
    const bytes = Buffer.from(r.stdout, 'base64');
    if (bytes.length > 24 * 1024 * 1024) throw Error('boxlite_file_limit');
    return bytes;
  }
  async preview(id: string, port: number) {
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('boxlite_invalid_port');
    const box = await this.box(id);
    const tunnel = await box.network.tunnel(new SocketAddress({ address: '127.0.0.1', port }));
    // Embedded tunnels have no service URL. The SDK's token policy applies only
    // to hosted tunnels. Never publish a port or accept any remote URI.
    if (tunnel.uri() !== null) throw Error('boxlite_private_tunnel_required');
    const proxy = await tunnel.forward({ type: 'tcp', host: '127.0.0.1', port: 0 });
    const addr = proxy.localAddr();
    if (addr.type !== 'tcp' || addr.host !== '127.0.0.1') {
      await proxy.close();
      throw Error('boxlite_private_tunnel_required');
    }
    return {
      url: `http://127.0.0.1:${addr.port}`,
      headers: {},
      release: () => {
        void proxy.close().catch(() => {});
      },
    };
  }
}

// The native file API cannot cross the guest's /tmp mount. Use the guest's stdin instead.
const safePath = `import os,sys,stat
path=sys.argv[1]
if not os.path.isabs(path) or os.path.realpath(path)!=path: raise ValueError()
`;
const writeFile =
  safePath +
  `import tempfile
fd,tmp=tempfile.mkstemp(dir=os.path.dirname(path))
try:
 with os.fdopen(fd,"wb") as out:
  remaining=int(sys.argv[2])
  while remaining:
   chunk=sys.stdin.buffer.read(min(remaining,65536))
   if not chunk: raise EOFError()
   out.write(chunk)
   remaining-=len(chunk)
 os.replace(tmp,path)
finally:
 if os.path.exists(tmp): os.unlink(tmp)
`;
const readGuest =
  safePath +
  `import base64
fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
if not stat.S_ISREG(os.fstat(fd).st_mode): raise ValueError()
with os.fdopen(fd,"rb") as src: print(base64.b64encode(src.read(24*1024*1024+1)).decode())
`;
