import {describe,it,expect,vi} from 'vitest';
import {SessionConfiguration} from './session-configuration.js';
describe('credential authorization boundaries',()=>{
 it('does not promise per-request revocation for direct model or guest tool credentials',async()=>{
  const bindings=[{id:'model',kind:'model',version:1},{id:'local',kind:'tool',version:1,execution:{location:'sandbox',credential_mode:'sandbox'}},{id:'broker',kind:'tool',version:1,execution:{location:'control_plane'}}];
  const pool={query:vi.fn().mockResolvedValueOnce({rows:[{definition:{connections:bindings,credential_mode:'sandbox'}}]}).mockResolvedValueOnce({rows:bindings.map(b=>({...b,name:b.id,enabled:true,status:'ready'}))})};
  const result=await new SessionConfiguration(pool as any,{} as any).authorization('tenant','session');
  expect(result.connections.map(c=>[c.id,c.revocation_scope,c.raw_secret_in_sandbox])).toEqual([['model','future_invocations',true],['local','future_invocations',true],['broker','before_dispatch',false]]);
 });
 it('marks changed Sandbox tool credentials as requiring a new pinned Session',async()=>{
  const bindings=[{id:'local',kind:'tool',version:1,execution:{location:'sandbox'}},{id:'broker',kind:'tool',version:1,execution:{location:'control_plane'}}];
  const pool={query:vi.fn().mockResolvedValueOnce({rows:[{definition:{connections:bindings}}]}).mockResolvedValueOnce({rows:bindings.map(b=>({...b,version:2,name:b.id,enabled:true,status:'ready'}))})};
  const result=await new SessionConfiguration(pool as any,{} as any).authorization('tenant','session');
  expect(result.connections.map(c=>[c.id,c.state])).toEqual([['local','changed'],['broker','ready']]);
 });
 it('revokes the binding without maintaining retired proxy grants',async()=>{
  const pool={query:vi.fn().mockResolvedValueOnce({rows:[{definition:{connections:[{id:'tool',kind:'tool'}]}}]}).mockResolvedValue({rows:[]})};
  const configuration=new SessionConfiguration(pool as any,{} as any);
  vi.spyOn(configuration,'authorization').mockResolvedValue({session_id:'session',connections:[]});
  await configuration.revoke('tenant','session','tool');
  expect(pool.query.mock.calls).toHaveLength(2);
  expect(pool.query.mock.calls[1]![0]).toContain('session_connection_revocations');
  expect(pool.query.mock.calls[1]![1]).toEqual(['tenant','session','tool']);
 });
});
