/** Cloud acceptance observer. Never dispatches tools or supplies model responses. */
import {Hexagon} from '../sdk/typescript/index.js';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve} from 'node:path';
import {openDatabase} from '../modules/storage/database.js';
import {loadLocalCipher,SecretStore} from '../modules/credentials/secret-store.js';
import {SandboxLifecycle} from '../modules/sandboxes/lifecycle.js';
import {createSandboxConnector} from '../integrations/sandboxes/registry.js';
import {RuntimeClient} from '../modules/sandboxes/runtime-client.js';
export async function observeAutonomousRun(sessionId:string,runId:string,quietWindowMs=120000){
 if(!Number.isSafeInteger(quietWindowMs)||quietWindowMs<120000||quietWindowMs>600000)throw Error('invalid_quiet_window');
 const pool=openDatabase(process.env.HEXAGON_ACCEPTANCE_DATABASE_URL??process.env.TEST_DATABASE_URL??process.env.DATABASE_URL??'postgres://hexagon@127.0.0.1:55432/hexagon');
 const dataDirectory=resolve(process.env.HEXAGON_DATA_DIR??'.local/control-plane');
 let stopped=false;let pid=0;let aborted=false;let restoration:Promise<void>|undefined;
 const resume=async()=>{
  if(!stopped)return;
  restoration??=(async()=>{
   await promisify(execFile)(process.execPath,['--import','tsx','tooling/local.ts','start'],{timeout:120000,maxBuffer:1024*1024});
   stopped=false;
  })();
  await restoration;
  console.log(JSON.stringify({acceptance_phase:'control_plane_restored',at:new Date().toISOString()}));
 };
 const interrupted=()=>{aborted=true;void resume().catch(()=>{});process.exitCode=130;};
 process.once('SIGINT',interrupted);process.once('SIGTERM',interrupted);
 const delay=()=>new Promise(r=>setTimeout(r,1000));
 try{
  const secrets=new SecretStore(pool,await loadLocalCipher(resolve(dataDirectory,'master.key')));
  const lifecycle=new SandboxLifecycle(pool,secrets,createSandboxConnector);
  let session:any;
  for(let n=0;n<600;n++){
   session=(await pool.query('SELECT * FROM sessions WHERE id=$1',[sessionId])).rows[0];
   const run=(await pool.query('SELECT state,error FROM runs WHERE id=$1',[runId])).rows[0];
   if(['failed','cancelled','completed'].includes(run.state))throw Error(run.error?.code??'run_finished_before_disconnect');
   if(run.state==='running'&&session.sandbox?.id)break;
   if(n===599)throw Error('runtime_start_timeout');await delay();
  }
  const other=(await pool.query("SELECT id FROM runs WHERE state IN ('running','provisioning','waiting_approval','waiting_authorization') AND id<>$1",[runId])).rows;
  if(other.length)throw Error('other_active_runs_prevent_disconnect');
  const binding=(await pool.query('SELECT secret_id FROM session_runtimes WHERE tenant_id=$1 AND session_id=$2',[session.tenant_id,sessionId])).rows[0];
  const connector=await lifecycle.access(session.tenant_id,sessionId);
  const token=await secrets.read(session.tenant_id,binding.secret_id,`runtime:${sessionId}`);
  const runtime=new RuntimeClient(connector,session.sandbox.id,token);
  const launchDeadline=Date.now()+180000;
  for(let n=0;n<120;n++){
   if(aborted)throw Error('acceptance_interrupted');
   const current=(await pool.query('SELECT state,error FROM runs WHERE id=$1',[runId])).rows[0];
   if(['failed','cancelled','completed'].includes(current.state))throw Error(current.error?.code??'run_finished_before_disconnect');
   if(Date.now()>launchDeadline)throw Error('runtime_start_timeout');
   try{const r=await runtime.request('GET',`/runs/${runId}`);if(r.state==='running')break;if(r.state==='exited')throw Error('finished_before_disconnect');}catch(e:any){if(e.message==='finished_before_disconnect')throw e;}
   if(n===119)throw Error('runtime_start_timeout');await delay();
  }
  pid=Number(await readFile(resolve(dataDirectory,'service.pid'),'utf8'));
  const api=await Hexagon.local();
  const apiRun=await api.run(runId);
  if(apiRun.session_id!==sessionId)throw Error('acceptance_control_plane_workspace_mismatch');
  const health=await (api as any).request('GET','/health');
  if(health.process_id!==pid)throw Error('control_plane_pid_mismatch');
  const before=(await runtime.request('GET',`/runs/${runId}/events?after=0`)).events;
  if(before.some((e:any)=>e.type==='tool.sandbox.completed'))throw Error('tool_finished_before_disconnect');
  // The managed service is started in its own process group. Terminate that
  // exact group so SSH/transport children cannot keep remote compute awake.
  const pgid=Number((await promisify(execFile)('ps',['-p',String(pid),'-o','pgid='])).stdout.trim());
  if(pgid!==pid||pid===process.pid)throw Error('control_plane_process_group_mismatch');
  if(aborted)throw Error('acceptance_interrupted');
  process.kill(-pid,'SIGKILL');stopped=true;
  for(let n=0;n<50;n++){
   try{process.kill(pid,0);}catch{break;}
   if(n===49)throw Error('control_plane_exit_unconfirmed');
   await new Promise(r=>setTimeout(r,100));
  }
  const disconnectedAt=Date.now();
  console.log(JSON.stringify({acceptance_phase:'control_plane_disconnected',quiet_window_ms:quietWindowMs,at:new Date(disconnectedAt).toISOString()}));
  // Reads can wake or keep alive provider-managed standby resources.
  // Do not send observer traffic during the disconnected execution window.
  const quietDeadline=Date.now()+quietWindowMs;
  while(Date.now()<quietDeadline){if(aborted)throw Error('acceptance_interrupted');await delay();}
  const observationStarted=Date.now();
  console.log(JSON.stringify({acceptance_phase:'reattaching',at:new Date(observationStarted).toISOString()}));
  let result:any;
  // Reattachment may encounter a transient provider outage. Retry only the
  // read, retaining the FIRST attachment time as the completion boundary.
  for(;;){
   if(aborted)throw Error('acceptance_interrupted');
   try{result=await runtime.request('GET',`/runs/${runId}`);break;}
   catch(error){if(Date.now()-observationStarted>=120000)throw error;await delay();}
  }
  const observationReturned=Date.now();
  const events:any[]=[];let cursor=0;
  for(let page=0;page<32;page++){
   const batch=await runtime.request('GET',`/runs/${runId}/events?after=${cursor}`);
   events.push(...batch.events);
   if(!batch.events.length)break;
   if(batch.cursor<=cursor)throw Error('runtime_event_cursor_stalled');
   cursor=batch.cursor;
   if(page===31)throw Error('acceptance_event_limit');
  }
  const calls=events.filter((e:any)=>e.type==='tool.sandbox.completed');
  if(aborted)throw Error('acceptance_interrupted');
  const exit=events.find((e:any)=>e.type==='harness.exited');
  // Attachment can wake compute before delivering a GET. Completion must
  // predate attachment, with a margin for clock and timestamp granularity.
  const completionAgeMs=typeof result.observed_at==='number'&&typeof exit?.time==='number'?(result.observed_at-exit.time)*1000:undefined;
  const quietCompletion=result.state==='exited'&&typeof exit?.time==='number'&&(completionAgeMs!==undefined
   ?completionAgeMs>observationReturned-observationStarted+2000
   :exit.time*1000<observationStarted-2000);
  return {observer_mode:'process-offline-v1',control_plane_process_terminated:true,quiet_window_ms:observationStarted-disconnectedAt,remote_exit_time:exit?.time,remote_observation_time:result.observed_at,completion_age_ms:completionAgeMs,observation_request_ms:observationReturned-observationStarted,completed_before_observation:quietCompletion,control_plane_stopped:true,disconnected_at:new Date(disconnectedAt).toISOString(),observed_terminal_at:new Date().toISOString(),disconnected_ms:Date.now()-disconnectedAt,runtime:result,tool_calls:calls.map((e:any)=>({type:e.type,data:e.data})),passed:quietCompletion&&result.exit_code===0&&calls.some((e:any)=>!e.data.result?.error&&!e.data.result?.isError)};
 }finally{try{await resume();}finally{process.removeListener('SIGINT',interrupted);process.removeListener('SIGTERM',interrupted);await pool.end();}}
}
