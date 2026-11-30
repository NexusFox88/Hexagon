import {expect,it} from 'vitest';
import {mkdtemp,mkdir,rm,readdir,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {reapOwnedTunnelDirectories} from './temporary-directories.js';
it('reaps dead Fly owners without touching live, legacy, symlink or other-provider paths',async()=>{
 const root=await mkdtemp(join(tmpdir(),'hexagon-owned-tunnel-test-'));
 const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});
 try{
  const dead=`hexagon-fly-proxy-${child.pid}-abcdef`,live=`hexagon-fly-proxy-${process.pid}-ghijkl`,legacy='hexagon-fly-proxy-ABCDEF';
  const other=`hexagon-instabox-${child.pid}-abcdef`,link=`hexagon-fly-proxy-${child.pid}-mnopqr`;
  for(const name of [dead,live,legacy,other])await mkdir(join(root,name),{mode:0o700});
  await symlink(join(root,legacy),join(root,link));
  expect(await reapOwnedTunnelDirectories('fly-proxy',root)).toBe(0);
  const exit=once(child,'exit');child.kill('SIGKILL');await exit;
  expect(await reapOwnedTunnelDirectories('fly-proxy',root)).toBe(1);
  expect((await readdir(root)).sort()).toEqual([live,legacy,other,link].sort());
 }finally{child.kill();await rm(root,{recursive:true,force:true});}
});
