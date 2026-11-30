import {build} from 'esbuild';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
let pending:Promise<Uint8Array>|undefined;
export function sandboxToolBundle():Promise<Uint8Array>{
  return pending??=(async()=>{
    const js=new URL('../../runtime/tool-executor.js',import.meta.url);
    const entry=fileURLToPath(existsSync(js)?js:new URL('../../runtime/tool-executor.ts',import.meta.url));
    const built=await build({entryPoints:[entry],bundle:true,platform:'node',format:'esm',target:'node22',write:false,
      banner:{js:"import {createRequire} from 'node:module'; const require=createRequire(import.meta.url);"}});
    return built.outputFiles![0]!.contents;
  })();
}
