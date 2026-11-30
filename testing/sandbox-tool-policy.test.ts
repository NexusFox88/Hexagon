import {expect,it} from 'vitest';
import {randomBytes,randomUUID} from 'node:crypto';
import {openDatabase} from '../modules/storage/database.js';
import {SecretCipher,SecretStore} from '../modules/credentials/secret-store.js';
import {Connections} from '../modules/connections/connections.js';
import {httpToolConnection} from '../integrations/tools/http-json.js';
it.skipIf(!process.env.TEST_DATABASE_URL)('defaults new tools to sandbox without implicit credential export and preserves explicit enterprise mode',async()=>{
 const pool=openDatabase(process.env.TEST_DATABASE_URL!),tenant=randomUUID();
 try{
  await pool.query('INSERT INTO tenants(id,name) VALUES($1,$1)',[tenant]);
  const connections=new Connections(pool,new SecretStore(pool,new SecretCipher(randomBytes(32))),[httpToolConnection]);
  const input={kind:'tool' as const,provider:'http-json',name:'Local tool',credential:'test-only',config:{base_url:'https://example.invalid',operations:{read:{path:'/read',method:'GET',description:'Read'}}}};
  const local=await connections.create(tenant,input);
  expect(local.execution).toEqual({location:'sandbox',credential_mode:'provider_native'});
  const result=await connections.validate(tenant,local.id);expect(result.status).toBe('invalid');expect(result.validation.code).toBe('tool_native_credentials_unsupported');
  const enterprise=await connections.create(tenant,{...input,execution:{location:'control_plane'}});
  expect(enterprise.execution.location).toBe('control_plane');
  await connections.patch(tenant,enterprise.id,{execution:{location:'sandbox',credential_mode:'sandbox'}});
  const changed=await connections.get(tenant,enterprise.id);expect(changed.status).toBe('draft');expect(changed.enabled).toBe(false);expect(changed.execution.credential_mode).toBe('sandbox');
 }finally{await pool.end();}
});
