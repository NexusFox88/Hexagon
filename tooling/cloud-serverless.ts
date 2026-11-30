import {openDatabase} from '../modules/storage/database.js';
import {observeAutonomousRun} from './autonomous-inspection.js';
import {inspectServerlessWorkspace} from './serverless-inspection.js';
import {verifiedWorkspaceRead,verifiedOpenClawExec} from './serverless-evidence.js';
/** Real, billable cloud acceptance. Uses configured local connections; IDs stay in private evidence. */
import {mkdir,writeFile,access,readFile,rename} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify,isDeepStrictEqual} from 'node:util';
import {resolve} from 'node:path';
import {Hexagon} from '../sdk/typescript/index.js';
const autonomous=process.argv.includes('--autonomous');
const resultContract=process.argv.includes('--result-contract');
const requestedProtocol=process.argv.find(value=>value.startsWith('--protocol='))?.slice('--protocol='.length);
if(requestedProtocol&&!['anthropic-compatible','openai-compatible','openai-responses'].includes(requestedProtocol))throw Error('invalid_acceptance_protocol');
const onlyLanguage=process.argv.find(value=>value.startsWith('--language='))?.slice('--language='.length);
if(onlyLanguage&&!['typescript','python'].includes(onlyLanguage))throw Error('invalid_acceptance_language');
const provider=process.argv[2],earlyIdle=process.argv.includes('--before-idle-deadline');
const harnessKey=process.argv[3]?.startsWith('--')? 'pi':process.argv[3]??'pi';
const reportName=provider+(harnessKey==='pi'?'':'-'+harnessKey)+(earlyIdle?'-early-idle':'')+(resultContract?'-result-contract':'')+(requestedProtocol?'-'+requestedProtocol:'');
if(!provider||provider==='daytona')throw Error('Provide a supported Sandbox provider (Daytona excluded)');
const acceptancePool=openDatabase(process.env.HEXAGON_ACCEPTANCE_DATABASE_URL??process.env.TEST_DATABASE_URL??'postgres://hexagon@127.0.0.1:55432/hexagon');
const acceptanceLock=await acceptancePool.connect();
try{
 const locked=(await acceptanceLock.query("SELECT pg_try_advisory_lock(hashtextextended('hexagon-cloud-acceptance',0)) AS locked")).rows[0].locked;
 if(!locked)throw Error('another_cloud_acceptance_is_running');
while(!process.argv.includes('--ignore-pause')&&await access('.local/serverless-harness-pause').then(()=>true,()=>false))await new Promise(r=>setTimeout(r,1000));
const client=await Hexagon.local(),connections=(await client.listConnections()).connections;
const candidates=connections.filter((c:any)=>c.kind==='sandbox'&&c.provider===provider&&c.enabled&&c.status==='ready');
const sandbox=(provider==='e2b'&&harnessKey!=='pi'?candidates.find((c:any)=>c.config.template!=='base'):undefined)??candidates[0];
if(!sandbox)throw Error('No ready Sandbox connection for '+provider);
const catalog=await client.catalog();
const autonomousTool=process.env.HEXAGON_ACCEPTANCE_TOOL_ID??connections.find((c:any)=>c.kind==='tool'&&c.provider==='exa'&&c.enabled&&c.status==='ready'&&c.execution?.location==='sandbox')?.id;
if(autonomous&&!autonomousTool)throw Error('A ready Sandbox-local Exa tool is required');
const directory=resolve(autonomous?'.local/autonomous-acceptance':harnessKey==='pi'?'.local/serverless-acceptance':'.local/serverless-harness-acceptance');await mkdir(directory,{recursive:true,mode:0o700});
let priorReport:any;
// Preserve each attempt, including failed cleanup, before replacing its latest report.
try{
 const previous=await readFile(resolve(directory,reportName+'.json'),'utf8');
 priorReport=JSON.parse(previous);
 const attempts=resolve(directory,'attempts');await mkdir(attempts,{recursive:true,mode:0o700});
 await writeFile(resolve(attempts,reportName+'-'+Date.now()+'-'+randomUUID()+'.json'),previous,{mode:0o600,flag:'wx'});
}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
const report:any={provider,harness:harnessKey,before_idle_deadline:earlyIdle,started_at:new Date().toISOString(),selected_sdk:onlyLanguage??'both',journeys:onlyLanguage?(priorReport?.journeys??[]).filter((j:any)=>j.language!==onlyLanguage):[]};
const save=async()=>{const path=resolve(directory,reportName+'.json'),temporary=path+`.${process.pid}.tmp`;await writeFile(temporary,JSON.stringify(report,null,2),{mode:0o600});await rename(temporary,path);};
const delay=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const terminal=(state:string)=>['completed','failed','cancelled'].includes(state);
for(const language of onlyLanguage?[onlyLanguage]:['typescript','python']){
 const id=harnessKey==='oci-python'?'custom.oci-python':harnessKey.startsWith('oci-')?`custom.matrix-${language}-${harnessKey}`:harnessKey;
 const registrations=catalog.harnesses.filter((h:any)=>h.id===id);
 const harness=(resultContract?registrations.find((h:any)=>h.capabilities.includes('initialization')):undefined)??registrations[0];
 const preferred=language==='python'?'openai-compatible':'anthropic-compatible';
 const protocol=requestedProtocol??(harness?.model_providers.includes(preferred)?preferred:harness?.model_providers[0]??preferred);
 const model=connections.find((c:any)=>c.kind==='model'&&c.provider===protocol&&c.config.model==='MiniMax-M3'&&c.enabled&&c.status==='ready');
 const row:any={started_at:new Date().toISOString(),language,protocol,...(process.env.HEXAGON_ACCEPTANCE_WORKSPACE?{acceptance_workspace:process.env.HEXAGON_ACCEPTANCE_WORKSPACE}:{}),...(harness?{harness:{id:harness.id,version:harness.version,...(harness.image?{image:{reference:harness.image.reference,digest:harness.image.digest,platform:harness.image.platform}}:{})}}:{})};report.journeys.push(row);await save();
 const invoke=async(method:string,args:any[]=[],kwargs:any={}):Promise<any>=>{
  if(language==='typescript')return (client as any)[method](...args);
  const source='import json,sys\nfrom hexagon import Hexagon\nc=Hexagon.local()\nm,a,k=json.loads(sys.argv[1])\nprint(json.dumps(getattr(c,m)(*a,**k)))';
  return JSON.parse((await promisify(execFile)('python3',['-c',source,JSON.stringify([method,args,kwargs])],{env:{...process.env,PYTHONPATH:resolve('sdk/python')},maxBuffer:8*1024*1024})).stdout);
 };
 const waitRun=async(id:string)=>{for(let n=0;n<600;n++){const r=await invoke('run',[id]);if(terminal(r.state))return r;await delay(1000);}throw Error('run_timeout');};
 try{
  if(!harness)throw Error('harness_not_registered');
  if(autonomous&&(!harness.capabilities.includes('tools')||!harness.capabilities.includes('conversation'))){row.status='unsupported_autonomous_journey';process.exitCode=2;continue;}
  if(!harness.model_providers.includes(protocol)){row.status='unsupported_model_protocol';process.exitCode=2;continue;}
  if(harness.image&&!catalog.connections.find((c:any)=>c.kind==='sandbox'&&c.provider===provider)?.capabilities.includes('oci_image')){row.status='unsupported_oci_provider';process.exitCode=2;continue;}
  if(!model)throw Error('No ready MiniMax-M3 '+protocol+' connection');
  const definition={...(resultContract?{identity:{name:'Contract acceptance agent',role:'Research assistant'},context:{text:'The output is consumed by an application.'},output_schema:{type:'object',properties:{answer:{type:'string'}},required:['answer'],additionalProperties:false}}:{}),name:(earlyIdle?'Early standby acceptance · ':'Serverless acceptance · ')+provider+' · '+harnessKey+' · '+language+' · '+protocol,harness:{id:harness.id,version:harness.version},sandbox_connection_id:sandbox.id,model_connection_id:model.id,credential_mode:(provider==='vercel'?'provider_native':'sandbox') as 'provider_native'|'sandbox',...(autonomous?{tools:{search:autonomousTool!}}:{}),resources:{timeout_seconds:900,idle_timeout_seconds:earlyIdle?180:harnessKey==='pi'?15:60}};
  row.preflight=language==='typescript'?await client.preflightSession(definition):await invoke('preflight_session',[],definition);
  const session=language==='typescript'?await client.createSession(definition):await invoke('create_session',[],definition);row.session=session.id;await save();
  const passphrase='MEMORY-'+randomUUID().slice(0,8),cache='FILE-'+randomUUID().slice(0,8);
  const submissionKey=randomUUID();row.submission_key=submissionKey;
  const first=await invoke('submit',[session.id,`${autonomous?'First run `sleep 30` with your shell tool and WAIT for that command to finish. Only after it finishes, call the provided search tool to search official Model Context Protocol documentation. Do not run the sleep and search in parallel. You must actually execute both commands. ':''}Our conversation password is ${passphrase}. Separately, the file code is ${cache}. These are DIFFERENT values. Use bash to write only the file code into hexagon-workspace-file in the working directory. Reply with the conversation password.`,submissionKey]);row.first=first.id;await save();
  if(autonomous){row.autonomy=await observeAutonomousRun(session.id,first.id,harnessKey==='oci-codex'?300000:120000);await save();if(!row.autonomy.passed)throw Error('autonomous_execution_failed');}
  const one=await waitRun(first.id);if(one.state!=='completed')throw Error(one.error?.code??'first_failed');
  row.first_completed=true;
  if(resultContract){
   if(one.output?.validation?.status!=='valid'||typeof one.output.structured?.answer!=='string')throw Error('structured_output_invalid');
   const snapshot=await invoke(language==='typescript'?'sessionInitialization':'session_initialization',[session.id]);
   if(snapshot.definition.identity?.name!==definition.identity?.name||!isDeepStrictEqual(snapshot.definition.output_schema,definition.output_schema))throw Error('initialization_contract_mismatch');
   if(snapshot.definition.combination.fingerprint!==row.preflight.combination.fingerprint)throw Error('preflight_contract_changed');
   const repeated=await invoke('run',[first.id]);if(JSON.stringify(repeated.output)!==JSON.stringify(one.output))throw Error('result_retrieval_changed');
   if(one.execution_identity?.session_id!==session.id)throw Error('execution_identity_missing');
   const duplicate=await invoke('submit',[session.id,one.input,submissionKey]);
   if(duplicate.id!==first.id)throw Error('submission_replay_created_run');
   const batch=await invoke('events',[first.id,'0']);const midpoint=batch.events[Math.floor(batch.events.length/2)];
   if(!midpoint)throw Error('missing_persisted_events');
   const replay=await invoke('events',[first.id,midpoint.id]);
   if(replay.events.some((e:any)=>BigInt(e.id)<=BigInt(midpoint.id)))throw Error('event_cursor_replay_duplicate');
   row.result_contract={validated:true,validation_source:one.output.validation.source,initialization_preserved:true,repeatable_result:true,idempotent_submission:true,cursor_replay:true,fingerprint:row.preflight.combination.fingerprint};
  }
  await save();
  if(harnessKey!=='pi'){const before=await inspectServerlessWorkspace(session.id);if(before.file!==cache)throw Error('first_file_mismatch');row.native_before=before.native_session;if(!row.native_before)throw Error('missing_native_session');}
row.original_resource=(await invoke('session',[session.id])).sandbox.id;
  if(earlyIdle){
   if(row.preflight.lifecycle.mode!=='provider_managed')throw Error('early_standby_requires_automatic_provider');
   await delay(60000);row.state_before_new_task=(await invoke('session',[session.id])).state;
   if(row.state_before_new_task!=='open')throw Error('early_standby_session_already_paused');
  }else{
  for(let n=0;n<180;n++){if((await invoke('session',[session.id])).state==='paused'){row.auto_slept=true;break;}await delay(1000);}
  if(!row.auto_slept)throw Error('idle_did_not_sleep');await save();
  if(row.preflight.lifecycle.mode==='provider_managed')await delay(45000);
  }
  await save();
  const second=await invoke('submit',[session.id,'Recall the conversation password (the MEMORY marker) from the previous turn. It is DIFFERENT from the FILE code. Use bash to cat hexagon-workspace-file without rewriting it. Reply with both values, labeling the conversation password and file code separately.',randomUUID()]);row.second=second.id;await save();
  const two=await waitRun(second.id);if(two.state!=='completed'||!two.output?.text.includes(passphrase)||!two.output?.text.includes(cache))throw Error(two.error?.code??'continuation_failed');
  if(resultContract){if(two.output?.validation?.status!=='valid')throw Error('resumed_structured_output_invalid');row.result_contract.resumed_validation_source=two.output.validation.source;}
  // Verify actual native tool output, not only the final answer's claim.
  if(harnessKey==='pi')row.file_verified=await verifiedWorkspaceRead((id,after)=>invoke('events',[id,after]),second.id,cache);
  else{const after=await inspectServerlessWorkspace(session.id);row.file_verified=after.file===cache;row.native_after=after.native_session;row.native_reused=!!row.native_before&&row.native_before===after.native_session;if(!row.native_reused)throw Error('native_session_changed');}
  if(!row.file_verified)throw Error('missing_real_file_read');
  if(harnessKey==='oci-openclaw'){row.shell_verified=await verifiedOpenClawExec((id,after)=>invoke('events',[id,after]),second.id);if(!row.shell_verified)throw Error('restored_shell_not_usable');}
  row.restored_resource=(await invoke('session',[session.id])).sandbox.id;row.context_retained=true;row.auto_woke=true;row.passed=true;row.status='passed';await save();
 }catch(e:any){row.status='failed';row.error=e.code??e.message;process.exitCode=1;await save();}
 finally{
  if(row.session){try{for(const id of [row.first,row.second].filter(Boolean)){if(!terminal((await invoke('run',[id])).state)){await invoke('cancel',[id]);await waitRun(id);}}try{await invoke('close',[row.session]);}catch(e:any){row.cleanup_initial_error=e.code??e.message;}
   for(let n=0;n<90;n++){row.cleanup=(await invoke('session',[row.session])).state;if(row.cleanup==='closed')break;await delay(2000);}
   if(row.cleanup!=='closed')throw Error('cleanup_not_confirmed');}catch(e:any){row.cleanup_error=e.code??e.message;process.exitCode=1;}}
  await save();console.log(JSON.stringify({provider,language,passed:row.passed??false,file_verified:row.file_verified??false,error:row.error,cleanup:row.cleanup}));
 }
}
console.log('Private evidence: '+resolve(directory,reportName+'.json'));

}finally{
 try{await acceptanceLock.query("SELECT pg_advisory_unlock(hashtextextended('hexagon-cloud-acceptance',0))");}
 finally{acceptanceLock.release();await acceptancePool.end();}
}
