/** Export scoped observations without private resource identifiers or credentials. */
import {autonomousAttemptVerdict,qualifiedJourney} from './autonomous-verdict.js';
import {readFile,writeFile,readdir,rename} from 'node:fs/promises';
async function replaceFile(path:string,content:string){const temporary=path+`.${process.pid}.tmp`;await writeFile(temporary,content);await rename(temporary,path);}
const root='.local/autonomous-acceptance/';
const plan=JSON.parse(await readFile(root+'expanded-plan.json','utf8'));
let disqualified:Record<string,string>={};try{disqualified=JSON.parse(await readFile(root+'disqualified-attempts.json','utf8'));}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
const attempts:any[]=[];
for(const file of (await readdir(root)).filter(name=>/^expanded-matrix(?:-[a-z0-9-]+)?\.json$/.test(name))){
 attempts.push(...JSON.parse(await readFile(root+file,'utf8')).cells);
}
const cells=[];
const observations:any[]=[];
for(const cell of plan.cells){
 const row={...cell,attempted_in_this_matrix:false,classification_basis:cell.status==='unsupported'?'current_adapter_contract':'not_yet_execution_evidence'};delete row.eligible;
 if(cell.eligible){
  const name=cell.provider+(cell.harness==='pi'?'':'-'+cell.harness)+'-result-contract-'+cell.protocol;
  let result:any;try{result=JSON.parse(await readFile(root+name+'.json','utf8'));}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  const recorded=qualifiedJourney(result?.journeys.find((j:any)=>j.language===cell.language&&j.protocol===cell.protocol&&j.harness?.version===cell.harness_version),disqualified);
  const attempt=attempts.filter((a:any)=>a.provider===cell.provider&&a.harness===cell.harness&&a.protocol===cell.protocol&&a.language===cell.language&&a.harness_version===cell.harness_version).sort((a:any,b:any)=>(Date.parse(b.attempt_started_at)||0)-(Date.parse(a.attempt_started_at)||0))[0];
  const stale=attempt?.attempt_started_at&&!(Date.parse(recorded?.started_at)>=Date.parse(attempt.attempt_started_at));
  const j=stale?undefined:recorded;
  row.status=autonomousAttemptVerdict(recorded,attempt);
  if(stale){
   row.attempted_in_this_matrix=true;
   row.classification_basis='attempt_did_not_record_fresh_journey';
   row.started_at=attempt.attempt_started_at;
   if(row.status==='failed')row.error='acceptance_did_not_record_fresh_journey';
  }
  if(j){
   row.evidence_origin=j.evidence_origin??(result.imported_from?'retained_prior_contract_journey':'expanded_matrix_journey');
   row.attempted_in_this_matrix=row.evidence_origin==='expanded_matrix_journey';
   row.classification_basis='real_cloud_observation';
   if(j.started_at)row.started_at=j.started_at;
   row.observed_at=j.autonomy?.observed_terminal_at;
   row.cleanup=j.cleanup??'unconfirmed';
   row.control_plane_process_terminated=j.autonomy?.control_plane_process_terminated===true;
   row.completed_before_observation=j.autonomy?.completed_before_observation===true;
   const calls=j.autonomy?.tool_calls??[];
   row.tool_calls_succeeded=calls.filter((call:any)=>call.data?.result&&!call.data.result.error&&!call.data.result.isError).length;
   row.tool_calls_failed=calls.filter((call:any)=>call.data?.result?.error||call.data?.result?.isError).length;
   row.result_retrieved=j.result_contract?.repeatable_result===true;
   row.file_restored=j.file_verified===true;row.conversation_restored=j.context_retained===true;
   row.lifecycle_mode=j.preflight?.lifecycle?.mode;
   row.compute_pause_observation=row.lifecycle_mode==='provider_managed'?'unverified_provider_managed':j.auto_slept?'provider_operation_completed':'unverified';
   if(typeof j.error==='string'&&/^[a-zA-Z0-9_.-]{1,100}$/.test(j.error))row.error=j.error;
   row.fingerprint=j.result_contract?.fingerprint;
   if(j.harness?.image)row.harness_image={digest:j.harness.image.digest,platform:j.harness.image.platform};
   if(row.status==='passed')observations.push({fingerprint:row.fingerprint,checked_at:j.autonomy.observed_terminal_at,clients:[cell.language],scenarios:['control-plane-process-offline','sandbox-local-model-and-exa','output-schema-object-answer-string','initialization-and-execution-identity','idempotent-submission','event-cursor-replay','repeatable-result','task-boundary-pause-and-wake','file-and-conversation-retained','cleanup-confirmed'],reference:'testing/evidence/2026-11-29-expanded-autonomous-matrix.md'});
  }
 }
 cells.push(row);
}
await replaceFile('testing/expanded-autonomous-results.json',JSON.stringify({contract:plan.contract,generated_at:new Date().toISOString(),model:'MiniMax-M3',scope:'Each SDK independently exercises both Messages and Chat Completions; Codex Responses cells are supplemental and never count as either requested protocol.',cells},null,2)+'\n');
console.log(JSON.stringify(cells.reduce((counts:any,row:any)=>(counts[row.status]=(counts[row.status]??0)+1,counts),{})));

if(process.argv.includes('--update-observations')){
 const file='modules/execution/verification.ts';const source=await readFile(file,'utf8');
 const marker='export const executionEvidence:ExecutionEvidence[]=';const start=source.indexOf(marker)+marker.length;const end=source.indexOf(';\nexport function evidenceFor',start);
 if(start<marker.length||end<start)throw Error('evidence_source_format_changed');
 const retained=JSON.parse(source.slice(start,end)).filter((x:any)=>x.reference!=='testing/evidence/2026-11-29-expanded-autonomous-matrix.md');
 await replaceFile(file,source.slice(0,start)+JSON.stringify([...retained,...observations.filter(x=>!retained.some((old:any)=>old.fingerprint===x.fingerprint&&old.checked_at===x.checked_at&&JSON.stringify(old.clients)===JSON.stringify(x.clients)))],null,2)+source.slice(end));
}
