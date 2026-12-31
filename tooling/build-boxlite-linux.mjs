// Package the compiled control plane and a Linux first-use installer.
// No private build caches, provider binaries, OS layers or model weights.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmod, copyFile, cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join,resolve,basename } from 'node:path';

const target=resolve(process.argv[2]??'.local/releases/hexagon-boxlite-linux-x64');
const app=join(target,'payload');
await mkdir(resolve(target,'..'),{recursive:true});
await mkdir(target,{mode:0o700});
const run=(command,args)=>execFileSync(command,args,{stdio:'inherit',env:{...process.env,COPYFILE_DISABLE:'1'}});
run('npm',['run','build:local','--',app]);
for(const item of ['hexagon','tooling/boxlite.mjs','tooling/boxlite-postgres.mjs','tooling/boxlite-image.mjs','tooling/boxlite-guest'])
  await cp(item,join(app,item),{recursive:true});
await copyFile('tooling/boxlite-linux-launcher.sh',join(target,'hexagon'));
for(const file of ['LICENSE','SECURITY.md','THIRD_PARTY_NOTICES.md'])await copyFile(file,join(target,file));
for(const file of [join(target,'hexagon'),join(app,'hexagon')])await chmod(file,0o755);
await writeFile(join(target,'README.md'),[
  '# Hexagon for Linux x86_64',
  'Run ./hexagon as a regular user in a private folder. Open Sessions to review code.',
  'First launch downloads pinned upstream tools and assembles the guest locally. Allow several hundred MB of network traffic.',
  'Requires KVM, user namespaces, Bubblewrap, Bash, curl, tar, xz and coreutils. See [the guide](payload/docs/boxlite.md).',
  'Model usage can incur charges. The VM can read the model key after confirmation.',
  'Local usage telemetry defaults to on. Set HEXAGON_TELEMETRY=0 before launch to opt out. See [privacy controls](payload/docs/telemetry.md).',
  'Run ./hexagon stop to stop management. Your workspace and exported files stay in your home directory.',
  ''
].join('\n'));
// The release retains original Hexagon artwork and generic icons. Upstream
// favicons and vendor logos are outside the redistribution review.
const icons=join(app,'apps/console/brands');
for(const name of await readdir(icons))
  if(!['terminal.svg','boxlite.svg','SIMPLE-ICONS-LICENSE.md','README.md'].includes(name))await rm(join(icons,name));
for(const name of ['app.js','harness-console.js','tool-catalog.js','provider-identity.js']){
  const file=join(app,'apps/console',name);
  const source=await readFile(file,'utf8');
  const updated=source.replace(/\.src=([^;\n]*?\/console\/brands\/[^;\n]*);/g,(_,expr)=>
    ".src=(("+expr+")==='/console/brands/boxlite.svg'?'/console/brands/boxlite.svg':'/console/brands/terminal.svg');");
  if(updated===source)throw Error('brand_reference_changed_'+name);
  await writeFile(file,updated);
  run(process.execPath,['--check',file]);
}
// Linux replaces assets after build:local. Keep the version without the stale fingerprint.
// files.sha256 below covers the final payload, including this manifest.
const manifest=join(app,'release.json');
const {format,version}=JSON.parse(await readFile(manifest,'utf8'));
await writeFile(manifest,JSON.stringify({format,version},null,2));
await writeFile(join(app,'README.md'),'See [Linux setup and recovery](docs/boxlite.md).\n');
run('npm',['run','release:check','--','--artifact',app]);
const audit=JSON.parse(await readFile('.local/release-audit/latest.json'));
await writeFile(join(target,'files.sha256'),audit.files.map(f=>f.sha256+'  payload/'+f.path).join('\n')+'\n');
const tar=target+'.tar.gz';
run('tar',['-czf',tar,'-C',target,'.']);
const digest=createHash('sha256').update(await readFile(tar)).digest('hex');
await writeFile(tar+'.sha256',digest+'  '+basename(tar)+'\n');
const tag=process.env.HEXAGON_RELEASE_TAG || '';
if(tag && !/^v[0-9][0-9A-Za-z.-]+$/.test(tag))throw Error('invalid_release_tag');
const script=(await readFile('tooling/install-boxlite.sh','utf8'))
  .replace("pinned_digest=''",`pinned_digest='${digest}'`)
  .replace("pinned_tag=''",`pinned_tag='${tag}'`);
const installer=resolve(target,'..','install.sh');
await writeFile(installer,script,{mode:0o755});
await writeFile(installer+'.sha256',createHash('sha256').update(script).digest('hex')+'  install.sh\n');
console.log(JSON.stringify({file:basename(tar),sha256:digest,files:audit.files.length,installer:basename(installer)}));
