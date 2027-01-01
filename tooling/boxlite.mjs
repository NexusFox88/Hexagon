import { createHash, randomUUID, X509Certificate } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile, rm, link, rename } from 'node:fs/promises';
import { Writable } from 'node:stream';
import { createInterface } from 'node:readline/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { exists, load, store, privateDatabase, privateDirectory, freePort } from './boxlite-postgres.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const packaged = await exists(join(root, 'tooling/local.js'));
const { usageCommand, blocked } = await import(packaged ? '../modules/telemetry/local.js' : '../modules/telemetry/local.ts');
const workspace = !packaged && process.argv[2] === 'workspace';
const data = workspace ? join(homedir(), '.hexagon', 'sdk-workspace')
  : resolve(process.env.HEXAGON_DATA_DIR || join(homedir(), '.hexagon', 'boxlite'));
const args = process.argv.slice(workspace ? 3 : 2);
const action = args[0] || 'start';
const resume = args.includes('--resume');
const tick = performance.now();
const stage = (name) => console.log(`[${((performance.now() - tick) / 1000).toFixed(1)}s] ${name}`);
const start = Date.now();
const image = packaged
  ? join(root, 'guest')
  : resolve(process.env.HEXAGON_BOXLITE_IMAGE ?? join(root, '.local/boxlite-image'));
let pgBin = packaged ? join(root, 'postgres/bin') : process.env.HEXAGON_PG_BIN;
const journal = join(data, 'first-task.json');
const portsFile = join(data, 'local-ports.json');
const controller = join(root, 'tooling', packaged ? 'local.js' : 'local.ts');
const childEnv = {
  HOME: homedir(),
  ...(blocked() ? { HEXAGON_TELEMETRY: '0' } : {}),
  PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
  HOST: '127.0.0.1',
  PREVIEW_HOST: '127.0.0.1',
  HEXAGON_DATA_DIR: data,
  ...(workspace ? {} : { HEXAGON_BOXLITE_IMAGE: image }),
  HEXAGON_DEPLOYMENT_MODE: 'local',
  HEXAGON_LOCAL_DISCOVERY_FILE: join(data, 'discovery.json'),
};
const call = promisify(execFile);
function showSession(job) {
  if (!job?.session) return;
  const origin = 'http://127.0.0.1:' + childEnv.PORT + '/console/';
  console.log('Session and downloads: ' + origin + '#sessions?id=' + encodeURIComponent(job.session));
  console.log('Run another task or copy SDK code: ' + origin + '#quickstart');
}
async function workspaceIdentity() {
  const current = await exists(join(data, 'connection.json'));
  if (current) {
    for (const name of ['master.key', 'owner.json', 'postgres.json', 'postgres/PG_VERSION']) {
      if (!(await exists(join(data, name)))) throw Error('workspace_identity_incomplete');
    }
  }
}
async function liveController() {
  const pid = Number(await readFile(join(data, 'service.pid'), 'utf8').catch(() => ''));
  if (!Number.isSafeInteger(pid) || pid < 2) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    if (e.code === 'ESRCH') return false;
    throw e;
  }
}
const help = `Hexagon on this computer
  ./hexagon                        Open the local Console
  ./hexagon doctor --sandbox boxlite
  ./hexagon quickstart --sandbox boxlite
  ./hexagon quickstart --resume | --new
  ./hexagon status | stop | start
  ./hexagon telemetry status | preview | enable | disable | reset
Local usage telemetry defaults on. Set HEXAGON_TELEMETRY=0 before starting to opt out.
Use a compatible Messages endpoint. In a noninteractive shell set HEXAGON_MODEL_URL,
HEXAGON_MODEL_ID and HEXAGON_MODEL_KEY and pass --allow-guest-model-key.
The model can incur charges. The isolated agent can read the model key.
Use a dedicated, limited key. No cloud sandbox account is needed.`;

async function control(command) {
  const argv = packaged ? [controller, command] : ['--import', 'tsx', controller, command];
  const run = call(process.execPath, argv, { env: childEnv, cwd: root, timeout: 105000 });
  const lines = createInterface({ input: run.child.stderr });
  lines.on('line', line => {
    if (line.startsWith('Hexagon local usage telemetry is on.')) console.error(line);
  });
  return (await run).stdout.trim();
}
async function ask(label, secret = false) {
  if (!process.stdin.isTTY) throw Error('interactive_input_required');
  const sink = new Writable({
    write(_chunk, _encoding, done) {
      done();
    },
  });
  const io = createInterface({
    input: process.stdin,
    terminal: true,
    output: secret ? sink : process.stdout,
    historySize: 0,
  });
  if (secret) process.stdout.write(label);
  try {
    return (await io.question(secret ? '' : label)).trim();
  } finally {
    io.close();
    if (secret) console.log();
  }
}
async function lock() {
  const active = join(data, 'quickstart.lock');
  const temp = active + '.' + randomUUID();
  await store(temp, { pid: process.pid });
  try {
    if (await exists(active)) {
      const previous = await load(active);
      if (!Number.isInteger(previous.pid) || previous.pid <= 1) throw Error('invalid_lock');
      try {
        process.kill(previous.pid, 0);
        throw Error('workspace_busy');
      } catch (err) {
        if (err.code !== 'ESRCH') throw err;
      }
      await rename(active, active + '.stale-' + previous.pid);
    }
    await link(temp, active);
  } finally {
    await rm(temp, { force: true });
  }
  return async () => {
    await rm(active, { force: true });
  };
}
async function prepare() {
  if (!pgBin || !(await exists(join(pgBin, 'initdb')))) throw Error('postgres_bundle_missing');

  // macOS may spend several seconds validating a freshly extracted executable.
  try {
    await call(join(pgBin, 'postgres'), ['--version'], { timeout: 45000 });
  } catch (error) {
    throw Error(error.killed ? 'postgres_probe_timeout' : 'postgres_binary_unavailable');
  }
  if (workspace) return;
  const module = await import('../integrations/sandboxes/boxlite.' + (packaged ? 'js' : 'ts'));
  if (packaged) {
    const components = await load(join(root, 'components.json'));
    childEnv.HEXAGON_BOXLITE_DIGEST = process.env.HEXAGON_BOXLITE_DIGEST = components.guest.manifests[0].digest;
  }
  // A self-signed leaf is useful for a private, loopback-only inference server.
  // Never import a CA, a private key, a chain, or a path supplied by an API client.
  if (process.env.HEXAGON_BOXLITE_HOST_CERT) {
    const pem = await readFile(process.env.HEXAGON_BOXLITE_HOST_CERT, 'utf8');
    const cert = new X509Certificate(pem);
    if (cert.ca || cert.subjectAltName !== 'DNS:host.boxlite.internal' ||
        !cert.verify(cert.publicKey) || pem.trim() !== cert.toString().trim())
      throw Error('invalid_boxlite_host_certificate');
    const file = join(data, 'model-host-' + createHash('sha256').update(cert.raw).digest('hex') + '.pem');
    if (!await exists(file)) await writeFile(file,cert.toString(),{mode:0o600,flag:'wx'});
    if (await readFile(file,'utf8') !== cert.toString()) throw Error('invalid_boxlite_host_certificate');
    childEnv.NODE_EXTRA_CA_CERTS = file;
    childEnv.HEXAGON_BOXLITE_PUBLIC_LEAF = cert.toString();
  }
  await module.checkBoxLite();
  stage('BoxLite and guest image ready');
}
async function startWorkspace() {
  const ports = (await exists(portsFile)) ? await load(portsFile) : null;
  await workspaceIdentity();
  const live = await liveController();
  if (workspace && live && !ports) throw Error('workspace_unreachable');
  if (ports && live) {
    childEnv.PORT = String(ports.api);
    childEnv.PREVIEW_PORT = String(ports.preview);
    const state = JSON.parse(await control('status'));
    if (workspace && state.process_id !== Number(await readFile(join(data, 'service.pid'), 'utf8')))
      throw Error('workspace_unreachable');
    if (state.process_id) {
      stage('Reusing the local control plane');
      return;
    }
    if (state.state !== 'stopped') throw Error('workspace_unreachable');
  }
  const api = await freePort(ports?.api ?? 8787);
  let preview = await freePort(ports?.preview ?? 8788);
  while (preview === api) preview = await freePort(0);
  await store(portsFile, { api, preview });
  childEnv.PORT = String(api);
  childEnv.PREVIEW_PORT = String(preview);
  childEnv.DATABASE_URL = await privateDatabase(data, pgBin);
  stage('Private PostgreSQL ready');
  await control('start');
}
async function connect(api, params, previous) {
  const saved = previous || (await api.createConnection(params));
  const v = saved.status === 'ready' ? saved : await api.validateConnection(saved.id);
  if (v.status !== 'ready') throw Error(v.validation?.code || 'connection_validation_failed');
  if (!v.enabled) await api.updateConnection(v.id, { enabled: true });
  return v.id;
}
async function choose(api) {
  const { connections } = await api.listConnections();
  const local = connections.find(
    (c) => c.provider === 'boxlite' && c.kind === 'sandbox' && c.enabled && c.status === 'ready',
  );
  const options = connections.filter(
    (c) => c.kind === 'model' && c.provider === 'anthropic-compatible' && c.enabled && c.status === 'ready',
  );
  let model = options.find((c) => c.id === process.env.HEXAGON_MODEL_CONNECTION_ID);
  if (process.env.HEXAGON_MODEL_CONNECTION_ID && !model) throw Error('model_connection_unavailable');
  if (!model && process.stdin.isTTY && options.length && !process.env.HEXAGON_MODEL_URL) {
    options.forEach((c, i) => console.log(`${i + 1}. ${new URL(c.config.base_url).host}  ${c.config.model}`));
    const choice = await ask('Use an existing model by number, or press Enter to add one: ');
    if (choice) {
      model = options[Number(choice) - 1];
      if (!model) throw Error('invalid_model_selection');
    }
  }
  let preset = false;
  if (!model && !process.env.HEXAGON_MODEL_URL && process.stdin.isTTY) {
    const choice = await ask(
      'Press Enter for MiniMax-M3 at api.minimaxi.com, or type custom for another Messages endpoint: ',
    );
    if (choice && choice !== 'custom') throw Error('invalid_model_selection');
    preset = !choice;
  }
  const base = preset
    ? 'https://api.minimaxi.com/anthropic'
    : model?.config.base_url || process.env.HEXAGON_MODEL_URL || (await ask('Messages base URL (HTTPS): '));
  const id = preset
    ? 'MiniMax-M3'
    : model?.config.model || process.env.HEXAGON_MODEL_ID || (await ask('Model ID: '));
  if (!model && process.env.HEXAGON_MODEL_KEY && !process.env.HEXAGON_MODEL_URL)
    throw Error('explicit_model_url_required');
  const target = new URL(base);
  if (target.protocol !== 'https:' || target.username || target.password || target.search || target.hash || !id)
    throw Error('invalid_model_endpoint');
  console.log(`Pi 1.5.2 will use ${target.host} / ${id} from a disposable local VM.
Verification and inference can incur charges. The agent can read the model key.
Task: create hello.txt containing "Hello from Hexagon" and one newline.
The VM has network access and no host workspace mounts.`);
  if (
    !args.includes('--allow-guest-model-key') &&
    (!process.stdin.isTTY || (await ask('Allow this task and model key access? [y/N] ')).toLowerCase() !== 'y')
  )
    throw Error('model_permission_required');
  const sandbox = await connect(api, { kind: 'sandbox', provider: 'boxlite', config: {}, name: 'BoxLite' }, local);
  const params = model
    ? null
    : {
        kind: 'model',
        provider: 'anthropic-compatible',
        name: 'Messages',
        config: { base_url: base, model: id },
        credential: process.env.HEXAGON_MODEL_KEY || (await ask('Dedicated model key (hidden): ', true)),
      };
  const modelId = await connect(api, params, model);
  return { sandbox, model: modelId };
}
async function firstTask(api) {
  let job = (await exists(journal)) ? await load(journal) : null;
  if (args.includes('--new') && job) {
    if (!['complete', 'failed_closed'].includes(job.phase) || resume) throw Error('unfinished_task');
    const suffix = randomUUID();
    if ((await exists(join(data, 'hello.txt'))) && job.artifact)
      await rename(join(data, 'hello.txt'), join(data, 'hello-' + suffix + '.txt'));
    await rename(journal, join(data, 'first-task-' + suffix + '.json'));
    job = null;
  }
  if (!job && resume) throw Error('no_saved_task');
  if (job?.phase === 'failed_closed') throw Error('previous_task_failed');
  if (job?.phase === 'complete') {
    console.log('The first task already completed. Use Console to start another task.');
    const bytes = Buffer.from(await api.downloadArtifact(job.artifact));
    if (!bytes.equals(Buffer.from('Hello from Hexagon\n'))) throw Error('readback_failed');
    const target = join(data, 'hello.txt');
    if (!(await exists(target))) await writeFile(target, bytes, { flag: 'wx', mode: 0o600 });
    if (!(await readFile(target)).equals(bytes)) throw Error('file_already_exists');
    console.log(target);
    showSession(job);
    return;
  }
  if (!job) {
    const connections = await choose(api);
    stage('Connections verified');
    const input = {
      name: 'First local task',
      sandbox_connection_id: connections.sandbox,
      model_connection_id: connections.model,
      harness: { id: 'pi', version: '1.5.2' },
      credential_mode: 'sandbox',
    };
    await api.preflightSession(input);
    job = { ...connections, phase: 'creating', key: randomUUID(), started: start };
    await store(journal, job);
    const session = await api.createSession(input);
    job.session = session.id;
    job.phase = 'submitting';
    await store(journal, job);
  }
  if (!job.session) throw Error('check_sessions_before_retry');
  if (!job.run) {
    const run = await api.submit(
      job.session,
      "Use the bash tool to run this exact command in the initial workspace. It creates the requested downloadable file hello.txt. The shell already has HEXAGON_ARTIFACT_DIR set. Keep the variable as written. After the command succeeds, tell me the file size in one sentence.\n\nmkdir -p \"$HEXAGON_ARTIFACT_DIR\" && printf 'Hello from Hexagon\\n' > \"$HEXAGON_ARTIFACT_DIR/hello.txt\" && wc -c \"$HEXAGON_ARTIFACT_DIR/hello.txt\"",
      job.key,
    );
    job.run = run.id;
    job.phase = 'observing';
    await store(journal, job);
  }
  showSession(job);
  stage('Observing the original Run');
  let previous;
  let run;
  const deadline = performance.now() + 300000;
  do {
    run = await api.run(job.run);
    if (run.state !== previous) {
      stage('Agent: ' + run.state);
      previous = run.state;
    }
    if (['completed', 'failed', 'cancelled'].includes(run.state)) break;
    if (performance.now() >= deadline) throw Error('observation_timeout');
    await delay(1000);
  } while (true);
  let failure;
  try {
    if (run.state !== 'completed' || !run.output?.text?.trim())
      throw Error(run.error?.code || 'agent_not_completed');
    const { artifacts } = await api.artifacts(job.run);
    const file = artifacts.find(
      (f) => f.name === 'hello.txt' && f.run_id === job.run && f.session_id === job.session,
    );
    if (!file) throw Error('artifact_missing');
    const bytes = Buffer.from(await api.downloadArtifact(file.id));
    if (
      !bytes.equals(Buffer.from('Hello from Hexagon\n')) ||
      bytes.length !== file.size ||
      createHash('sha256').update(bytes).digest('hex') !== file.sha256
    )
      throw Error('artifact_integrity_failed');
    const destination = join(data, 'hello.txt');
    if (!job.artifact) {
      job.artifact = file.id;
      job.phase = 'downloading';
      await store(journal, job);
    }
    if (job.artifact !== file.id) throw Error('artifact_changed');
    if (!(await exists(destination))) await writeFile(destination, bytes, { flag: 'wx', mode: 0o600 });
    if (!(await readFile(destination)).equals(bytes)) throw Error('file_already_exists');
    stage('Verified 19 bytes: ' + destination);
    console.log(run.output.text.replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/g, '').slice(0, 1200));
    job.verified ??= Date.now();
    job.phase = 'closing';
    await store(journal, job);
  } catch (error) {
    failure = error;
  }
  const session = await api.request('GET', '/sessions/' + encodeURIComponent(job.session));
  const closed = session.state === 'closed' ? session : await api.close(job.session);
  if (closed.state !== 'closed') throw Error('cleanup_pending');
  stage('Local VM removed');
  if (failure) {
    job.phase = 'failed_closed';
    await store(journal, job);
    throw failure;
  }
  const retained = await api.downloadArtifact(job.artifact);
  if (!Buffer.from(retained).equals(Buffer.from('Hello from Hexagon\n'))) throw Error('readback_failed');
  job.phase = 'complete';
  job.finished = Date.now();
  await store(journal, job);
  stage('Download verified again after cleanup');
  console.log(
    `First result: ${((job.verified - job.started) / 1000).toFixed(1)}s from command start, excluding download.`,
  );
}

async function main() {
  if (workspace) {
    if (['--help', 'help', '-h'].includes(action)) {
      console.log('npm run workspace [-- start|status|stop]\nStarts a local API and Console with a private database. No sandbox is created.');
      return;
    }
    if (args.length > 1 || !['start', 'status', 'stop'].includes(action)) throw Error('workspace_command');
    if (process.env.HEXAGON_DATA_DIR && resolve(process.env.HEXAGON_DATA_DIR) !== data)
      throw Error('workspace_override');
    if (process.getuid?.() === 0) throw Error('workspace_root');
    if (!['darwin-arm64', 'linux-x64'].includes(process.platform + '-' + process.arch))
      throw Error('workspace_platform');
  }
  if (action === 'telemetry') return usageCommand(args.slice(1));
  if (['help', '--help', '-h'].includes(action)) {
    console.log(help);
    return;
  }
  if (process.env.HEXAGON_DEPLOYMENT_MODE && process.env.HEXAGON_DEPLOYMENT_MODE !== 'local')
    throw Error('boxlite_local_only');
  if (!['start', 'status', 'stop', 'doctor', 'quickstart'].includes(action)) throw Error('invalid_command');
  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--sandbox' && args[i + 1] === 'boxlite') {
      i++;
      continue;
    }
    if (!['--resume', '--new', '--allow-guest-model-key'].includes(args[i])) throw Error('invalid_command');
  }
  process.umask(0o077);
  await privateDirectory(data);
  const release = await lock();
  try {
    if (workspace && !(await liveController()) && await exists(join(data, 'postgres/postmaster.pid'))) {
      // A missing service PID is not proof that the running database is unused.
      if (!(await exists(portsFile))) throw Error('workspace_unreachable');
      const { api } = await load(portsFile);
      if ((await freePort(api)) !== api) throw Error('workspace_unreachable');
    }
    if (workspace && (action === 'start' || (action === 'stop' && await exists(join(data, 'postgres/postmaster.pid'))))) {
      const { databaseTools } = await import('./workspace-db/bootstrap.mjs');
      pgBin = await databaseTools(data, stage);
    }
    if (action === 'stop' || action === 'status') {
      if (!(await exists(portsFile))) {
        console.log('Local service is stopped.');
        return;
      }
      const ports = await load(portsFile);
      childEnv.PORT = String(ports.api);
      if (await liveController()) console.log(await control(action));
      else console.log('Local service is stopped.');
      if (action === 'stop' && (await exists(join(data, workspace ? 'postgres/postmaster.pid' : 'postgres')))) await privateDatabase(data, pgBin, 'stop');
      return;
    }
    if (!workspace) process.env.HEXAGON_BOXLITE_IMAGE = image;
    process.env.HEXAGON_DATA_DIR = data;
    console.log('Local workspace: ' + data);
    await prepare();
    if (action === 'doctor') {
      console.log('Ready for local execution. No model was called.');
      return;
    }
    const defaultDiscovery = join(homedir(), '.hexagon', 'local.json');
    const existing = await load(defaultDiscovery).catch(() => null);
    if (!(await exists(defaultDiscovery)) || existing?.data_directory === data)
      childEnv.HEXAGON_LOCAL_DISCOVERY_FILE = defaultDiscovery;
    else if (!workspace)
      console.log('Another workspace is the SDK default. Set HEXAGON_DATA_DIR to ' + data + ' to select this one.');
    await startWorkspace();
    const consoleUrl = 'http://127.0.0.1:' + childEnv.PORT + '/console/';
    console.log('Console: ' + consoleUrl);
    if (workspace) {
      console.log('In the terminal where you run your SDK example:');
      console.log('export HEXAGON_DATA_DIR="$HOME/.hexagon/sdk-workspace"');
      console.log('Choose one example with Python or TypeScript:');
      console.log('  Reopen a worker job. No sandbox or model key needed.');
      console.log('  https://docs.hexagon.autos/en/build/existing-worker');
      console.log('  Run a cloud agent. Connect E2B and a Messages model in Console. Both may charge for usage.');
      console.log('  https://docs.hexagon.autos/en/start/first-session#e2b');
      console.log('If you used a cloud sandbox, close the Session and confirm deletion first.');
      console.log('Stop the workspace with npm run workspace -- stop.');
      return;
    }
    if (!args.length && process.stdout.isTTY && process.env.HEXAGON_NO_OPEN !== '1' &&
        (process.platform === 'darwin' || process.env.DISPLAY || process.env.WAYLAND_DISPLAY)) {
      try {
        await call(process.platform === 'darwin' ? 'open' : 'xdg-open', [consoleUrl], { timeout: 5000 });
      } catch {
        console.log('Open the Console address above in a browser on this computer.');
      }
    }
    if (action === 'start') return;
    console.log('To resume after an interruption: ./hexagon quickstart --resume');
    const { Hexagon } = await import('../sdk/typescript/dist/index.js');
    const api = await Hexagon.local({ quickstart: true, dataDirectory: data, baseUrl: 'http://127.0.0.1:' + childEnv.PORT });
    await firstTask(api);
  } finally {
    await release();
  }
}

const fixes = {
  workspace_unreachable: 'Cannot verify the service identity. Check the private service.log before restarting.',
  workspace_platform: 'Use an Apple silicon Mac or x64 Linux, or use npm run local with your own PostgreSQL.',
  workspace_install_failed: 'Check disk space and access to registry.npmjs.org, then run npm run workspace again.',
  workspace_command: 'Use npm run workspace [-- start|status|stop].',
  workspace_override: 'Unset HEXAGON_DATA_DIR to use the separate SDK workspace.',
  workspace_root: 'Run npm run workspace as a regular user.',
  invalid_command: help,
  workspace_identity_incomplete:
    'Restore the original database and owner files together. No replacement identity was generated.',
  file_already_exists: 'Move the existing hello.txt to a safe location. Your file was left untouched.',
  verification_failed: 'Check the model endpoint, key, quota and network in Console before retrying.',
  artifact_integrity_failed: 'The received artifact failed the size, contents or SHA-256 check.',
  boxlite_image_mismatch: 'Reinstall the complete local bundle.',
  boxlite_local_only: 'Select the local control plane to use this computer.',
  explicit_model_url_required: 'Set HEXAGON_MODEL_URL together with HEXAGON_MODEL_KEY.',
  postgres_probe_timeout: 'PostgreSQL startup check timed out. Check disk pressure and run doctor again.',
  postgres_binary_unavailable: 'Check the PostgreSQL binary for this platform and its execution permissions.',
  boxlite_memory: 'Use a machine with at least 2 GiB of memory.',
  agent_not_completed: 'Check the model, tool access and Run events in Console.',
  artifact_missing: 'The task ended without hello.txt. Inspect the Run in Console.',
  previous_task_failed:
    'The previous Session is closed. Inspect it in Console, then use --new for another attempt.',
  unfinished_task: 'Resume the current task before starting a new one.',
  cleanup_pending: 'Resume to verify the VM was removed. Do not start a second task.',
  boxlite_kvm_unavailable: 'Enable hardware virtualization and grant this user access to /dev/kvm.',
  boxlite_platform_unsupported: 'Use Apple Silicon or Linux with KVM.',
  boxlite_virtualization_unavailable: 'Hardware virtualization is not available.',
  boxlite_image_unavailable: 'Check the package or build the local guest with npm run build:boxlite-image.',
  boxlite_engine_unavailable: 'Install the native BoxLite component for this CPU and operating system.',
  boxlite_disk_space: 'Free at least 2 GiB on the workspace volume.',
  postgres_bundle_missing: 'Use the local bundle or set HEXAGON_PG_BIN to a PostgreSQL bin directory.',
  unsafe_workspace_permissions: 'Choose a private directory owned by your user with mode 0700.',
  check_sessions_before_retry: 'Session creation is uncertain. Inspect Sessions before taking further action.',
  model_permission_required: 'Stopped before inference. No permission to deliver the key to Pi.',
  interactive_input_required: help,
  observation_timeout: 'The run may still be active. Resume observation without submitting a second task.',
  workspace_busy: 'Another launch is in progress. Use the original terminal or try again after it completes.',
};
main().catch(async (error) => {
  const reason = error.code || error.message;
  const code = /^[A-Za-z0-9_]{1,70}$/.test(reason) ? reason : 'local_start_failed';
  console.error('Hexagon: ' + code + '. ' + (fixes[code] || 'Inspect the local Console or private service log.'));
  if (await exists(journal)) {
    const job = await load(journal).catch(() => null);
    console.error(
      job?.phase === 'failed_closed'
        ? 'Session closed. For a new billable task: ./hexagon quickstart --new'
        : 'Saved task: ./hexagon quickstart --resume',
    );
  }
  process.exitCode = 1;
});
