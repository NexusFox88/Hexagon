// Build the offline Guest OCI layout. Only the builder contacts registries.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, writeFile, copyFile, stat, mkdtemp, rm, symlink, cp, rename } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { JsBoxlite } from '@boxlite-ai/boxlite';

const arch = process.arch;
const pinned = {
  arm64: '94f81d83e0b4004eac3b36d9895112740bd9d5524a2981fe6fb7b3e4324f7170',
  x64: 'c0f2c86bffc717a7b42cb53ff6022ff5f51f25f355ef496fca4b06b316e78fcd',
}[arch];
if (!pinned) throw Error('unsupported_guest_architecture');
const base = resolve(process.env.HEXAGON_IMAGE_BUILD_DIR ?? '.local/boxlite-build');
const home = join(base, 'home'),
  stage = join(base, 'stage');
const output = resolve(process.argv[2] ?? '.local/boxlite-image');
await mkdir(base, { recursive: true, mode: 0o700 });
const scratch = await mkdtemp(join(base, 'layer-'));
const layout = join(scratch, 'image'),
  blobs = join(layout, 'blobs/sha256');
const sha = (body) => createHash('sha256').update(body).digest('hex');
async function jsonBlob(body, mediaType) {
  const bytes = JSON.stringify(body),
    hash = sha(bytes);
  await writeFile(join(blobs, hash), bytes);
  return { digest: 'sha256:' + hash, size: Buffer.byteLength(bytes), mediaType };
}
const manifest = join(home, 'images/manifests/sha256-' + pinned + '.json');
try {
  await mkdir(blobs, { recursive: true });
  if (!(await stat(manifest).catch(() => null))) {
    const runtime = new JsBoxlite({ homeDir: home });
    try {
      await runtime.images.pull('docker.io/library/python@sha256:' + pinned);
    } finally {
      runtime.close();
    }
  }
  const raw = await readFile(manifest);
  if (sha(raw) !== pinned) throw Error('base_manifest_mismatch');
  const image = JSON.parse(raw.toString());
  async function readPinned(ref, folder, suffix) {
    const id = ref.digest.replace('sha256:', '');
    const body = await readFile(join(home, 'images', folder, 'sha256-' + id + suffix));
    if (sha(body) !== id) throw Error('base_blob_mismatch');
    return body;
  }
  const config = JSON.parse((await readPinned(image.config, 'configs', '.json')).toString());
  for (const layer of image.layers)
    await writeFile(join(blobs, layer.digest.slice(7)), await readPinned(layer, 'layers', '.tar.gz'));
  await mkdir(stage, { recursive: true });
  for (const file of ['package.json', 'package-lock.json'])
    await copyFile(join('tooling/boxlite-guest', file), join(stage, file));
  execFileSync(
    'npm',
    [
      'ci',
      '--prefer-offline',
      '--ignore-scripts',
      '--os=linux',
      '--cpu=' + arch,
      '--libc=glibc',
      '--no-audit',
      '--no-fund',
    ],
    { cwd: stage, stdio: 'inherit' },
  );
  const modules = join(stage, 'node_modules');
  const pi = JSON.parse(await readFile(join(modules, '@earendil-works/pi-coding-agent/package.json'), 'utf8'));
  if (pi.version !== '1.5.2') throw Error('pi_version_mismatch');
  const guest = join(scratch, 'tree/opt/hexagon-pi/node_modules');
  await mkdir(guest, { recursive: true });
  await cp(modules, guest, {
    recursive: true,
    verbatimSymlinks: true,
    filter: (p) => !p.includes('/node-linux-') && !p.includes('/.bin') && !p.endsWith('.map'),
  });
  const bin = join(guest, 'node/bin');
  await mkdir(bin, { recursive: true });
  const linuxNode = join(modules, 'node-linux-' + arch, 'bin/node');
  await copyFile(linuxNode, join(bin, 'node'));
  await mkdir(join(scratch, 'tree/usr/local/bin'), { recursive: true });
  await symlink('/opt/hexagon-pi/node_modules/node/bin/node', join(scratch, 'tree/usr/local/bin/node'));
  const layerTar = join(scratch, 'pi.tar'),
    packed = layerTar + '.gz';
  execFileSync('tar', ['-cf', layerTar, '-C', join(scratch, 'tree'), 'opt', 'usr'], {
    env: { ...process.env, COPYFILE_DISABLE: '1' },
  });
  const rawHash = createHash('sha256');
  await pipeline(
    createReadStream(layerTar).on('data', (chunk) => rawHash.update(chunk)),
    createGzip({ level: 5 }),
    createWriteStream(packed),
  );
  const digest = sha(await readFile(packed));
  await rename(packed, join(blobs, digest));
  image.layers.push({
    mediaType: 'application/vnd.oci.image.layer.v1.tar+gzip',
    digest: 'sha256:' + digest,
    size: (await stat(join(blobs, digest))).size,
  });
  config.rootfs.diff_ids.push('sha256:' + rawHash.digest('hex'));
  config.history?.push({ created_by: 'Hexagon Pi 1.5.2' });
  image.config = await jsonBlob(config, 'application/vnd.oci.image.config.v1+json');
  const entry = await jsonBlob(image, 'application/vnd.oci.image.manifest.v1+json');
  entry.platform = { os: 'linux', architecture: config.architecture };
  await writeFile(
    join(layout, 'index.json'),
    JSON.stringify({ schemaVersion: 2, mediaType: 'application/vnd.oci.image.index.v1+json', manifests: [entry] }),
  );
  await writeFile(join(layout, 'oci-layout'), '{"imageLayoutVersion":"1.0.0"}');
  await mkdir(resolve(output, '..'), { recursive: true });
  await rename(layout, output);
  console.log(entry.digest);
} finally {
  await rm(scratch, { recursive: true, force: true });
}
