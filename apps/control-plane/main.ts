import {LocalUsage} from '../../modules/telemetry/local.js';
import {HarnessImages} from '../../modules/harnesses/images.js';
import {consoleRelease} from '../../modules/deployment/console-release.js';
import {fileURLToPath} from 'node:url';
import {LocalAccess} from '../../modules/credentials/local-access.js';
import {publishLocalDiscovery} from '../../modules/deployment/local-discovery.js';
import {configureOutboundProxy} from '../../modules/deployment/outbound.js';
import {deploymentMode} from '../../modules/deployment/mode.js';
import {DeploymentSettings,deploymentEnvironment} from '../../modules/deployment/settings.js';
import {localChatConnection} from '../../integrations/models/boxlite-local.js';
import { boxliteConnection } from '../../integrations/sandboxes/boxlite.js';
import { sandboxConnections, createSandboxConnector } from '../../integrations/sandboxes/registry.js';
import { HarnessPackages } from '../../modules/execution/harness-packages.js';
import { piAdapter } from '../../integrations/harnesses/pi.js';
import { HarnessRegistry } from '../../modules/execution/harness.js';
import { Previews } from '../../modules/sandboxes/previews.js';
import { createPreviewServer } from './preview-server.js';
import { httpToolConnection } from '../../integrations/tools/http-json.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { openDatabase } from '../../modules/storage/database.js';
import { initializeOwner, authenticateIdentity } from '../../modules/credentials/api-auth.js';
import { loadLocalCipher, SecretStore } from '../../modules/credentials/secret-store.js';
import { Connections } from '../../modules/connections/connections.js';
import { Sessions } from '../../modules/execution/sessions.js';
import { createServer } from './server.js';
import { SandboxLifecycle } from '../../modules/sandboxes/lifecycle.js';
import {responsesModelConnection} from '../../integrations/models/openai-responses.js';
import {openaiModelConnection} from '../../integrations/models/openai-compatible.js';
import { anthropicModelConnection } from '../../integrations/models/anthropic-compatible.js';
import { openCodeAdapter } from '../../integrations/harnesses/opencode.js';
import { ExecutionWorker } from '../../modules/execution/worker.js';

const mode=deploymentMode(process.env);
const data = resolve(process.env.HEXAGON_DATA_DIR ?? '.local/control-plane');
const deployment = new DeploymentSettings(data);
const initialDeployment = mode.mode==='local'?await deployment.read():undefined;
if(initialDeployment)Object.assign(process.env,deploymentEnvironment(initialDeployment.config,process.env));
const outbound=configureOutboundProxy(process.env);
if(mode.mode==='local')await mkdir(data, { recursive: true, mode: 0o700 });
const cipher = mode.mode==='hosted'?mode.cipher:await loadLocalCipher(resolve(data, 'master.key'));
const pool = openDatabase(process.env.DATABASE_URL ?? 'postgres://hexagon@127.0.0.1:55432/hexagon');
if(mode.mode==='hosted'){const identity=await authenticateIdentity(pool,`Bearer ${mode.token}`);if(!identity||identity.role!=='owner')throw new Error('hosted_owner_identity_required');}
const owner = mode.mode==='local'?await initializeOwner(pool):null;
if (owner) {
  await writeFile(resolve(data, 'owner.json'), JSON.stringify(owner), { mode: 0o600, flag: 'wx' });
  process.stdout.write(`Initial API access saved to ${resolve(data, 'owner.json')} (private file).\n`);
}
const secrets = new SecretStore(pool, cipher);
const localPreview = mode.mode==='local' && Boolean(process.env.HEXAGON_BOXLITE_IMAGE)
  && ['127.0.0.1','localhost','::1'].includes(process.env.HOST??'127.0.0.1');
const connections = new Connections(pool, secrets, [...(mode.mode==='local'?[boxliteConnection]:[]), ...sandboxConnections, anthropicModelConnection, localPreview?localChatConnection:openaiModelConnection, responsesModelConnection, httpToolConnection]);
const harnesses = new HarnessRegistry([openCodeAdapter, piAdapter], new HarnessPackages(pool), new HarnessImages(pool,secrets));
const lifecycle = new SandboxLifecycle(pool, secrets, createSandboxConnector);
const previews = new Previews(pool, lifecycle, { scheme: process.env.PREVIEW_SCHEME ?? 'http', domain: process.env.PREVIEW_DOMAIN ?? 'localhost', port: Number(process.env.PREVIEW_PORT ?? 8788) });
const previewApp = createPreviewServer(previews);
await previewApp.listen({ host: process.env.PREVIEW_HOST ?? '127.0.0.1', port: Number(process.env.PREVIEW_PORT ?? 8788) });
const sessions = new Sessions(pool, connections, harnesses, secrets);
const worker = new ExecutionWorker(pool, secrets, lifecycle, harnesses);
const localAccess=mode.mode==='local'&&['127.0.0.1','localhost','::1'].includes(process.env.HOST??'127.0.0.1')?new LocalAccess(data,localPreview):undefined;
const release=await consoleRelease(fileURLToPath(new URL('../console/',import.meta.url)));
const usage=localAccess && ['first','returning'].includes(process.env.HEXAGON_USAGE_LAUNCH??'') ? new LocalUsage() : undefined;
const app = createServer(pool, { usage, harnessImages:new HarnessImages(pool,secrets), consoleRelease:release,localAccess,connections, sessions, lifecycle, previews, ...(mode.mode==='local'?{deployment,deploymentRevision:initialDeployment?.revision}:{}), workerHealth: () => worker.health(), credentialHealth: tenant => secrets.health(tenant) });
const apiAddress=await app.listen({ host: process.env.HOST ?? '127.0.0.1', port: Number(process.env.PORT ?? 8787) });
if(localAccess)await publishLocalDiscovery(data,apiAddress);
worker.start();
if(process.env.HEXAGON_USAGE_LAUNCH==='returning')usage?.record('service','start','ok');
process.stdout.write('Hexagon API and execution worker running.\n');
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, async () => {
  await worker.stop();
  await app.close();
  await previewApp.close();
  await pool.end();
  // All owned work has drained. Tear down remaining provider/proxy connections;
  // waiting for their remote keep-alive peers can otherwise prevent local stop.
  await outbound.destroy();
  // Provider SDKs can retain their own pools outside the global dispatcher.
  // Owned work and durable writes have completed; these pools must not keep a
  // deliberately stopped control plane alive.
  process.exit(0);
});
