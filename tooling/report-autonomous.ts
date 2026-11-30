/** Publish only scoped outcomes, never resource IDs, returned content or credential configuration. */
import {readFile,writeFile} from 'node:fs/promises';
const providers=['e2b','modal','fly-machines','vercel','boat','instabox','freestyle','agent37','upstash','sprites','blaxel'];
const harnesses=['pi','opencode','oci-codex','oci-hermes','oci-openclaw','oci-opencode','custom.applications','oci-python'];
const rows:any[]=[];
for(const provider of providers)for(const harness of harnesses){
 let result:any;try{result=JSON.parse(await readFile(`.local/autonomous-acceptance/${provider}${harness==='pi'?'':'-'+harness}.json`,'utf8'));}catch{}
 for(const sdk of ['python','typescript']){
  const row:any={sandbox:provider,harness,sdk,status:'unverified'};
  if(harness.startsWith('oci-')&&!['e2b','modal','fly-machines'].includes(provider))row.status='unsupported_oci_provider';
  const journey=result?.journeys.find((j:any)=>j.language===sdk);
  if(journey){
   row.model_protocol=journey.protocol;
   if(journey.harness)row.tested_harness=journey.harness;
   row.observer_mode=journey.autonomy?.observer_mode??'read-only-polling';
   row.quiet_window_verified=journey.autonomy?.observer_mode==='process-offline-v1'&&journey.autonomy?.completed_before_observation===true;
   row.control_plane_process_terminated=journey.autonomy?.control_plane_process_terminated===true;
   row.control_plane_inactive_execution=journey.autonomy?.passed===true;
   row.disconnected_execution=row.control_plane_process_terminated&&row.control_plane_inactive_execution;
   row.session_pause_wake=journey.auto_slept===true&&journey.auto_woke===true;
   row.lifecycle=journey.preflight?.lifecycle;
   row.compute_pause_observation=journey.preflight?.lifecycle?.mode==='provider_managed'?'unverified_provider_managed':journey.auto_slept?'provider_operation_completed':'unverified';
   row.file_retained=journey.file_verified===true;
   row.conversation_retained=journey.context_retained===true;
   row.cleanup=journey.cleanup??'unconfirmed';
   row.status=journey.passed&&row.control_plane_inactive_execution&&row.cleanup==='closed'?(row.quiet_window_verified?'passed':'process_disconnect_unverified'):journey.cleanup_error?'cleanup_unconfirmed':journey.status==='failed'?'failed':'in_progress';
   if(journey.error)row.failure=String(journey.error).match(/^[a-z][a-z0-9_]+$/)?journey.error:'see_private_evidence';
  }
  rows.push(row);
 }
}
const report={schema_version:1,contract:'sandbox-local-v1',generated_at:new Date().toISOString(),notes:['Actual MiniMax and Exa calls. No reverse tunnel.','Unsupported OCI is an adapter boundary, not a failed model task.','DeepSeek and Claude Code recipes have no registered built image in this workspace: unverified.','Aider does not declare Tools or native continuation; the full journey is unsupported.','Arbitrary custom Harness source/images are not certified by a sample.','Session pause/wake is distinct from actual compute suspension. Provider-managed standby remains unverified where the provider exposes no observable paused state; no idle billing claim is made.'],rows};
await writeFile('testing/autonomous-execution-results.json',JSON.stringify(report,null,2)+'\n');
const counts:Record<string,number>={};for(const r of rows)counts[r.status]=(counts[r.status]??0)+1;
console.log(counts);
