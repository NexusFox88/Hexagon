import {lstat,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

/** SIGKILL cannot run finally. Never remove a live owner's, legacy or symlink directory. */
export async function reapOwnedTunnelDirectories(provider:'instabox'|'fly-proxy',root=tmpdir()) {
 if(!['instabox','fly-proxy'].includes(provider))throw Error('invalid_temporary_directory_namespace');
 const pattern=new RegExp(`^hexagon-${provider}-([1-9][0-9]*)-[A-Za-z0-9]{6}$`);
 let removed=0;
 for(const name of await readdir(root)){
  const match=pattern.exec(name);if(!match)continue;
  const pid=Number(match[1]);if(!Number.isSafeInteger(pid)||pid===process.pid)continue;
  const directory=join(root,name);
  try{
   const stat=await lstat(directory);
   if(!stat.isDirectory()||(process.getuid&&stat.uid!==process.getuid()))continue;
   try{process.kill(pid,0);continue;}
   catch(error){if((error as NodeJS.ErrnoException).code!=='ESRCH')continue;}
   await rm(directory,{recursive:true,force:true});removed++;
  }catch{ /* Concurrent release and inaccessible paths are not ours to force. */ }
 }
 return removed;
}
