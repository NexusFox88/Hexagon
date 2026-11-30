import {mkdtemp,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach,expect,it} from 'vitest';
import {DeploymentSettings,deploymentEnvironment,deploymentInput} from '../modules/deployment/settings.js';
const directories:string[]=[];afterEach(async()=>{await Promise.all(directories.splice(0).map(d=>rm(d,{recursive:true,force:true})));});
it('persists atomic private configuration and rejects stale writes',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'hexagon-deployment-'));directories.push(dir);const settings=new DeploymentSettings(dir);const before=await settings.read();
 const config={no_proxy:['api.instabox.sh']};
 const saved=await settings.update({config,expected_revision:before.revision});expect(saved.restart_required).toBe(true);
 expect((await new DeploymentSettings(dir).read()).config).toEqual(config);
 await expect(settings.update({config:{no_proxy:[]},expected_revision:before.revision})).rejects.toMatchObject({code:'deployment_configuration_changed'});
 expect((await stat(join(dir,'deployment.json'))).mode&0o777).toBe(0o600);expect(JSON.parse(await readFile(join(dir,'deployment.json'),'utf8')).no_proxy).toEqual(['api.instabox.sh']);
});
it('applies environment overrides and persists bypass without dropping loopback',()=>{
 const config=deploymentInput.parse({outbound_proxy:'http://127.0.0.1:8888',no_proxy:['api.instabox.sh']});
 const env=deploymentEnvironment(config,{HTTPS_PROXY:'http://127.0.0.1:9999',NO_PROXY:'local.example'});
 expect(env.HTTPS_PROXY).toBe('http://127.0.0.1:9999');expect(env.https_proxy).toBe(env.HTTPS_PROXY);expect(env.http_proxy).toBe(env.HTTP_PROXY);expect(env.NO_PROXY).toBe('127.0.0.1,localhost,api.instabox.sh,local.example');expect(env.HEXAGON_ACCESS_TUNNEL).toBeUndefined();expect(env.HEXAGON_ACCESS_URL).toBeUndefined();
 expect(deploymentInput.safeParse({outbound_proxy:'http://user:secret@proxy.example'}).success).toBe(false);
 expect(deploymentInput.safeParse({ingress:{mode:'external',url:'http://example.com'}}).success).toBe(false);
});


it('routes a bypassed provider directly with inherited IPv6 and CIDR entries',async()=>{
 const {createServer}=await import('node:http');const {getGlobalDispatcher,setGlobalDispatcher}=await import('undici');const {configureOutboundProxy}=await import('../modules/deployment/outbound.js');
 const original=getGlobalDispatcher();let proxied=0;
 const target=createServer((_req,res)=>res.end('direct')),proxy=createServer((_req,res)=>{proxied++;res.writeHead(502);res.end();});
 await new Promise<void>(r=>target.listen(0,'127.0.0.1',r));await new Promise<void>(r=>proxy.listen(0,'127.0.0.1',r));
 const dispatcher=configureOutboundProxy({HTTP_PROXY:`http://127.0.0.1:${(proxy.address() as {port:number}).port}`,NO_PROXY:'127.0.0.1,localhost,::1,.local,10.0.0.0/8,172.16.0.0/12'});
 try{const response=await fetch(`http://127.0.0.1:${(target.address() as {port:number}).port}`);expect(await response.text()).toBe('direct');expect(proxied).toBe(0);}finally{setGlobalDispatcher(original);await dispatcher.close();await Promise.all([target,proxy].map(s=>new Promise<void>(r=>s.close(()=>r()))));}
});
