import {it,expect} from 'vitest';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {sandboxToolBundle} from './runtime-bundle.js';
import {validateToolExecution} from './execution-policy.js';
it('preserves legacy brokerage and refuses implicit credential delivery or lost approval',()=>{
 const connection={provider:'http-json',config:{base_url:'https://example.com',operations:{read:{path:'/read',method:'GET',description:'Read'}}}};
 expect(validateToolExecution(connection).location).toBe('control_plane');
 expect(()=>validateToolExecution({...connection,execution:{location:'sandbox'}})).toThrow('tool_native_credentials_unsupported');
 expect(validateToolExecution({...connection,execution:{location:'sandbox',credential_mode:'sandbox'}}).location).toBe('sandbox');
 expect(()=>validateToolExecution({...connection,config:{...connection.config,operations:{write:{path:'/write',method:'POST',description:'Write',approval:true}}},execution:{location:'sandbox',credential_mode:'sandbox'}})).toThrow('tool_sandbox_approval_unsupported');
});
it('executes an authenticated tool locally without a broker and deduplicates calls',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'hexagon-local-tools-'));
 try{
  const bundle=join(directory,'tools.mjs');await writeFile(bundle,await sandboxToolBundle());
  const result=await promisify(execFile)('python3',['runtime/test_local_tools.py'],{env:{...process.env,HEXAGON_TEST_TOOL_BUNDLE:bundle},timeout:20000});
  expect(result.stderr).toContain('OK');
 }finally{await rm(directory,{recursive:true,force:true});}
});
