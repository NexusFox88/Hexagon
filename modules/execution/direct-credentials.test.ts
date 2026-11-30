import {expect,it,vi} from 'vitest';
import {ExecutionWorker} from './worker.js';
import {HarnessRegistry} from './harness.js';

it.each(['sandbox','provider_native'])('constructs a direct %s invocation without reverse URLs or grants',async mode=>{
 const model={id:'model',kind:'model',enabled:true,status:'ready',version:2,secret_id:'model-secret'};
 const run={id:'run',tenant_id:'tenant',session_id:'session',input:'hello'};
 const session={id:'session',definition:{credential_mode:mode,harness:{id:'fixture',version:'1'},connections:[{id:'model',version:2,provider:'openai-compatible',config:{base_url:'https://model.test/v1',model:'test'}}]}};
 const query=vi.fn(async(sql:string)=>{
  if(sql.startsWith('SELECT state FROM runs'))return {rows:[{state:'running'}]};
  if(sql.startsWith('SELECT secret_id FROM run_invocations'))return {rows:[]};
  if(sql.startsWith('SELECT enabled,status'))return {rowCount:2,rows:[model,model]};
  if(sql.startsWith('SELECT * FROM connections'))return {rows:[model]};
  if(sql.includes('FROM session_tools'))return {rows:[]};
  return {rows:[],rowCount:1};
 });
 const db={query,release:vi.fn()},pool={query,connect:async()=>db};
 const read=vi.fn(async()=> 'original-test-key'),save=vi.fn(async()=> 'encrypted-record');
 const invocation=vi.fn((_id,_input,model)=>({id:'run',command:['fixture'],env:{MODEL_KEY:model.credential,MODEL_URL:model.base_url}}));
 const registry=new HarnessRegistry([{definition:{id:'fixture',version:'1',capabilities:[],model_providers:['openai-compatible']},install:vi.fn(),invocation,result:vi.fn()}]);
 const worker=new ExecutionWorker(pool as any,{read,save} as any,{} as any,registry);
 const result=await (worker as any).invocation(run,session,undefined,mode==='provider_native');
 expect(result.env.MODEL_URL).toBe('https://model.test/v1');expect(result.credential_boundary).toBe('direct-v1');
 const {native_credential_access,...guest}=result;
 if(mode==='provider_native'){
  expect(JSON.stringify(guest)).not.toContain('original-test-key');
  expect(native_credential_access).toEqual([{base_url:'https://model.test/v1',provider:'openai-compatible',credential:'original-test-key'}]);
 }else{expect(guest.env.MODEL_KEY).toBe('original-test-key');expect(native_credential_access).toBeUndefined();}
 expect(query.mock.calls.map(c=>c[0]).join('\n')).not.toContain('access_grants');
 expect(save).toHaveBeenCalled();
});

it.each(['valid','expired','changed'])('checks %s Sandbox Tool credentials before delivery',async state=>{
 const model={id:'model',kind:'model',enabled:true,status:'ready',version:2,secret_id:'model-secret'};
 const execution={location:'sandbox',credential_mode:'sandbox'};
 const config={authentication:'oauth',operations:['list_contacts']};
 const tool={id:'tool',kind:'tool',provider:'google-contacts',enabled:true,status:'ready',version:state==='changed'?2:1,secret_id:'tool-secret',binding_name:'search',config,execution};
 const session={id:'session',definition:{credential_mode:'sandbox',harness:{id:'fixture',version:'1'},tool_bindings:{search:'tool'},connections:[{...model,provider:'openai-compatible',config:{base_url:'https://model.test/v1',model:'test'}},{...tool,version:1}]}};
 const query=vi.fn(async(sql:string)=>{
  if(sql.startsWith('SELECT state FROM runs'))return {rows:[{state:'running'}]};
  if(sql.startsWith('SELECT secret_id FROM run_invocations'))return {rows:[]};
  if(sql.startsWith('SELECT enabled,status'))return {rowCount:2,rows:[model,model]};
  if(sql.startsWith('SELECT * FROM connections'))return {rows:[model]};
  if(sql.includes('FROM session_tools'))return {rows:[tool]};
  return {rows:[],rowCount:1};
 });
 const db={query,release:vi.fn()},pool={query,connect:async()=>db};
 const read=vi.fn(async(_tenant,id)=>id==='tool-secret'?JSON.stringify({type:'oauth_v1',access_token:'access-fixture',refresh_token:'refresh-must-not-export',expires_at:Date.now()+(state==='expired'?-1:3600000)}):'model-fixture');
 const save=vi.fn(async()=> 'encrypted');
 const registry=new HarnessRegistry([{definition:{id:'fixture',version:'1',capabilities:['tools'],model_providers:['openai-compatible']},install:vi.fn(),invocation:(_id,_input,_model,_native,tools)=>({id:'run',command:['fixture'],env:{},tools}),result:vi.fn()}]);
 const worker=new ExecutionWorker(pool as any,{read,save} as any,{} as any,registry);
 const invoke=()=> (worker as any).invocation({id:'run',tenant_id:'tenant',input:'hello'},session,undefined,false);
 if(state!=='valid'){
  await expect(invoke()).rejects.toThrow(state==='expired'?'tool_authorization_expired':'session_connection_changed');
  expect(save).not.toHaveBeenCalled();
 }else{
  const result=await invoke();expect(result.tools.executors.search.credential).toBe('access-fixture');
  expect(JSON.stringify(result)).not.toContain('refresh-must-not-export');
 }
});
