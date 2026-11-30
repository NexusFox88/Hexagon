import {afterEach,expect,it,vi} from 'vitest';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {BlaxelConnector} from './blaxel.js';
afterEach(()=>vi.unstubAllGlobals());

it('observes long preparation commands without exceeding the native synchronous wait limit',async()=>{
 let command:any;
 const fetcher=vi.fn(async(_url:string,options:RequestInit)=>{
  if(options.method==='POST'){command=JSON.parse(String(options.body));return Response.json({status:'running'});}
  return Response.json({status:'completed',stdout:'prepared',stderr:'',exitCode:0});
 });vi.stubGlobal('fetch',fetcher);
 const c=new BlaxelConnector({workspace:'team'},'private-account-key');
 (c as any).urls.set('sandbox','https://sandbox.bl.run');
 expect(await c.execute('sandbox','prepare',{timeout_seconds:180})).toMatchObject({stdout:'prepared',exit_code:0});
 expect(command).toMatchObject({timeout:180,keepAlive:true,waitForCompletion:false});
 expect(fetcher.mock.calls).toHaveLength(2);
});

it('uses one bounded native guard and reconciles a lost response by exact process name',async()=>{
 let accepted:any;
 const fetcher=vi.fn(async(_url:string,options:RequestInit)=>{
  if(options.method==='POST'){accepted=JSON.parse(String(options.body));throw Error('lost_response');}
  return accepted?Response.json({...accepted,status:'running'}):new Response(null,{status:404});
 });vi.stubGlobal('fetch',fetcher);
 const c=new BlaxelConnector({workspace:'team'},'private-account-key');
 (c as any).urls.set('sandbox','https://sandbox.bl.run');
 await c.keepAwakeForRun('sandbox','run-one',900);
 await c.keepAwakeForRun('sandbox','run-one',900);
 expect(accepted).toMatchObject({name:'hexagon-run-run-one',keepAlive:true,timeout:900,waitForCompletion:false});
 expect(accepted.command).not.toContain('private-account-key');
 expect(fetcher.mock.calls.filter(([,o])=>o.method==='POST')).toHaveLength(1);
 await expect(c.keepAwakeForRun('sandbox','../escape',900)).rejects.toThrow('invalid_run_keepalive');
});

it('releases locally when the Run completes and bounds an abandoned invocation',async()=>{
 const root=await mkdtemp(join(tmpdir(),'hexagon-keepalive-'));
 const state=join(root,'runs','run-one','state.json');
 await mkdir(join(root,'runs','run-one'),{recursive:true});
 const helper=new URL('./blaxel-run-keepalive.py',import.meta.url).pathname;
 try{
  await writeFile(state,JSON.stringify({state:'running'}));
  const active=promisify(execFile)('python3',[helper,state,'3']);
  await new Promise(r=>setTimeout(r,200));
  await writeFile(state,JSON.stringify({state:'exited'}));
  expect((await active).stdout).toBe('');
  await writeFile(state,JSON.stringify({state:'running'}));
  const pulsing=promisify(execFile)('python3',[helper,state,'3','--pulse']);
  await new Promise<void>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('guard_activity_not_observed')),3000);
   pulsing.child.stdout!.once('data',()=>{clearTimeout(timer);resolve();});
   void pulsing.catch(error=>{clearTimeout(timer);reject(error);});
  });
  await writeFile(state,JSON.stringify({state:'exited'}));
  expect((await pulsing).stdout).toBe('hexagon-run-active\n');
  await rm(state);
  await expect(promisify(execFile)('python3',[helper,state,'1'])).rejects.toMatchObject({code:124});
 }finally{await rm(root,{recursive:true,force:true});}
});
