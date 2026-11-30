/** Serial real-cloud matrix: disconnect tests terminate the shared local control plane. */
import {autonomousVerdict,completedAutonomousAttempt,qualifiedJourney} from './autonomous-verdict.js';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile,open,rename} from 'node:fs/promises';
import {resolve} from 'node:path';
import {Hexagon} from '../sdk/typescript/index.js';
import {openDatabase} from '../modules/storage/database.js';
const client=await Hexagon.local();
const catalog=await client.catalog();
const connections=(await client.listConnections()).connections;
const harnesses=['pi','opencode','oci-codex','oci-hermes','oci-openclaw','oci-opencode','custom.applications','oci-python','oci-aider'];
const protocols=['anthropic-compatible','openai-compatible'];
const directory=resolve('.local/autonomous-acceptance');await mkdir(directory,{recursive:true,mode:0o700});
const selected=process.argv.find(x=>x.startsWith('--provider='))?.slice(11);
if(selected&&!catalog.connections.some((x:any)=>x.kind==='sandbox'&&x.provider===selected&&x.provider!=='daytona'))throw Error('invalid_acceptance_provider');
const group=process.argv.find(x=>x.startsWith('--group='))?.slice(8);
if(group&&!/^[a-z0-9-]{1,40}$/.test(group))throw Error('invalid_acceptance_group');
const chosenHarnesses=process.argv.find(x=>x.startsWith('--harnesses='))?.slice(12).split(',');
if(chosenHarnesses?.some(h=>!harnesses.includes(h)))throw Error('invalid_acceptance_harness');
const chosenLanguages=process.argv.find(x=>x.startsWith('--languages='))?.slice(12).split(',');
if(chosenLanguages?.some(x=>!['python','typescript'].includes(x)))throw Error('invalid_acceptance_language');
const chosenProtocols=process.argv.find(x=>x.startsWith('--protocols='))?.slice(12).split(',');
if(chosenProtocols?.some(x=>![...protocols,'openai-responses'].includes(x)))throw Error('invalid_acceptance_protocol');
const filename=resolve(directory,process.argv.includes('--plan-only')?'expanded-plan.json':selected?`expanded-matrix-${selected}${group?'-'+group:''}.json`:'expanded-matrix.json');
const report:any={started_at:new Date().toISOString(),contract:'autonomous-results-v2',cells:[]};
const save=async()=>{const temporary=filename+`.${process.pid}.tmp`;await writeFile(temporary,JSON.stringify(report,null,2),{mode:0o600});await rename(temporary,filename);};
const planOnly=process.argv.includes('--plan-only');
const excluded=new Set((process.argv.find(x=>x.startsWith('--exclude-providers='))?.slice('--exclude-providers='.length)??'').split(',').filter(Boolean));
let disqualified:Record<string,string>={};try{disqualified=JSON.parse(await readFile(resolve(directory,'disqualified-attempts.json'),'utf8'));}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
const passed=(journey:any)=>autonomousVerdict(qualifiedJourney(journey,disqualified))==='passed';
for(const spec of catalog.connections.filter((x:any)=>x.kind==='sandbox'&&x.provider!=='daytona'))for(const harness of harnesses)for(const protocol of (harness==='oci-codex'?[...protocols,'openai-responses']:protocols))for(const language of ['typescript','python']){
 const provider=spec.provider;
 const id=harness==='oci-python'?'custom.oci-python':harness.startsWith('oci-')?`custom.matrix-${language}-${harness}`:harness;
 const registrations=catalog.harnesses.filter((h:any)=>h.id===id);
 const registration=registrations.find((h:any)=>h.capabilities.includes('initialization'))??registrations[0];
 const row:any={provider,harness,protocol,language,status:'unverified',...(protocol==='openai-responses'?{supplemental:true}:{})};report.cells.push(row);
 if(!registration){row.reason='harness_not_registered';continue;}
 row.harness_version=registration.version;
 if(!registration.capabilities.includes('tools')||!registration.capabilities.includes('conversation')){row.status='unsupported';row.reason='harness_does_not_declare_tool_and_conversation_contract';continue;}
 if(!registration.capabilities.includes('initialization')){row.status='unsupported';row.reason='harness_does_not_declare_initialization_contract';continue;}
 if(registration.image&&!spec.capabilities.includes('oci_image')){row.status='unsupported';row.reason='provider_does_not_accept_oci_images';continue;}
 if(!registration.model_providers.includes(protocol)){row.status='unsupported';row.reason='harness_model_protocol_not_supported';continue;}
 if(!connections.some((c:any)=>c.kind==='sandbox'&&c.provider===provider&&c.enabled&&c.status==='ready')){row.reason='sandbox_connection_not_ready';continue;}
 if(!connections.some((c:any)=>c.kind==='model'&&c.provider===protocol&&c.config.model==='MiniMax-M3'&&c.enabled&&c.status==='ready')){row.reason='model_connection_not_ready';continue;}
 row.eligible=true;
}
for(const row of report.cells)row.classification_basis=row.status==='unsupported'?'current_adapter_contract':'not_yet_execution_evidence';
await save();
console.log(JSON.stringify({cells:report.cells.length,eligible:report.cells.filter((x:any)=>x.eligible).length,unsupported:report.cells.filter((x:any)=>x.status==='unsupported').length}));
if(planOnly)process.exit(0);
for(const row of report.cells.filter((x:any)=>excluded.has(x.provider)&&x.eligible))row.reason='excluded_pending_environment_repair';
await save();
const harnessPriority=['oci-openclaw','oci-hermes','oci-codex','oci-opencode','oci-python','opencode','pi','custom.applications'];
const pending=report.cells.filter((x:any)=>x.eligible&&(!selected||x.provider===selected)&&(!chosenHarnesses||chosenHarnesses.includes(x.harness))&&(!chosenLanguages||chosenLanguages.includes(x.language))&&(!chosenProtocols||chosenProtocols.includes(x.protocol))&&!excluded.has(x.provider));
pending.sort((a:any,b:any)=>harnessPriority.indexOf(a.harness)-harnessPriority.indexOf(b.harness));
for(const row of pending){
 const {provider,harness,protocol,language}=row;
 const name=provider+(harness==='pi'?'':'-'+harness)+'-result-contract-'+protocol;
 let old:any;try{old=JSON.parse(await readFile(resolve(directory,name+'.json'),'utf8'));}catch{}
 const journey=old?.journeys.find((j:any)=>j.language===language&&j.protocol===protocol&&j.harness?.version===row.harness_version);
 if(passed(journey)){
  let snapshot:any;
  if(journey.acceptance_workspace!==process.env.HEXAGON_ACCEPTANCE_WORKSPACE){
   const manifest=JSON.parse(await readFile(resolve(directory,'workspaces/manifest.json'),'utf8'));
   const workspace=journey.acceptance_workspace?manifest.workspaces.find((w:any)=>w.provider===journey.acceptance_workspace):{database_url:'postgres://hexagon@127.0.0.1:55432/hexagon'};
   if(!workspace)throw Error('unknown_acceptance_workspace');
   const pool=openDatabase(workspace.database_url);
   try{snapshot=(await pool.query('SELECT definition FROM sessions WHERE tenant_id=$1 AND id=$2',['local-workspace',journey.session])).rows[0];if(!snapshot)throw Error('missing_evidence_session');}
   finally{await pool.end();}
  }else snapshot=await client.sessionInitialization(journey.session);
  const pins=(snapshot as any).definition.connections;
  const currentConnections=(await client.listConnections()).connections;
  const unchanged=Array.isArray(pins)&&pins.every((pin:any)=>currentConnections.some((connection:any)=>connection.id===pin.id&&connection.version===pin.version&&connection.enabled&&connection.status==='ready'));
  if(unchanged){row.status='passed';row.classification_basis='retained_scoped_cloud_observation';row.reused_report=true;await save();continue;}
 }
 // Never overwrite a resource journal whose cleanup remains unresolved.
 const unresolved=old?.journeys.find((j:any)=>j.session&&j.cleanup!=='closed'&&(j.language===language||!j.error));
 if(unresolved){
  if(unresolved.acceptance_workspace!==process.env.HEXAGON_ACCEPTANCE_WORKSPACE&&!unresolved.error){row.reason='owned_by_another_acceptance_workspace';await save();continue;}
  row.status='cleanup_required';report.stopped_reason='resource_cleanup_requires_reconciliation';await save();break;
 }
 row.status='running';row.attempt_started_at=new Date().toISOString();await save();console.log(JSON.stringify(row));
 const log=await open(resolve(directory,name+'-'+language+'.log'),'a',0o600);
 try{row.exit_code=await new Promise((done,reject)=>{const child=spawn(process.execPath,['--import','tsx','tooling/cloud-serverless.ts',provider,harness,'--autonomous','--result-contract','--protocol='+protocol,'--language='+language],{stdio:['ignore',log.fd,log.fd]});child.on('error',reject);child.on('close',done);});}
 finally{await log.close();}
 let result:any;try{result=JSON.parse(await readFile(resolve(directory,name+'.json'),'utf8'));}catch{}
 const j=result?.journeys.find((j:any)=>j.language===language&&j.protocol===protocol);
 const fresh=j?.started_at&&Date.parse(j.started_at)>=Date.parse(row.attempt_started_at);
 row.status=j?.harness?.version===row.harness_version&&completedAutonomousAttempt(j,row.attempt_started_at,row.exit_code)?'passed':'failed';row.classification_basis=fresh?'real_cloud_observation':'attempt_did_not_start';row.error=fresh?j?.error:'acceptance_did_not_record_fresh_journey';row.cleanup=j?.cleanup;row.cleanup_error=j?.cleanup_error;
 await save();console.log(JSON.stringify(row));
 if(!process.argv.includes('--no-export'))await new Promise<void>((done,reject)=>{const child=spawn(process.execPath,['--import','tsx','tooling/export-autonomous-matrix.ts','--update-observations'],{stdio:'inherit'});child.on('error',reject);child.on('close',code=>code===0?done():reject(Error('matrix_export_failed')));});
 if(j?.session&&j.cleanup!=='closed'){report.stopped_reason='resource_cleanup_requires_reconciliation';break;}
 if(row.status==='failed'&&process.argv.includes('--stop-on-failure')){report.stopped_reason='failed_cell_requires_review';break;}
}
report.completed_at=new Date().toISOString();await save();
if(report.cells.some((c:any)=>['failed','cleanup_required'].includes(c.status)))process.exitCode=1;
