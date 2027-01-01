import {it,expect} from 'vitest';
import {mkdtemp,mkdir,writeFile,symlink,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inventory,publicBlockers} from './release-audit.js';
it('rejects private data, credential patterns and symlinks without printing values',async()=>{
 const root=await mkdtemp(join(tmpdir(),'hexagon-release-'));
 try{await mkdir(join(root,'.local'));await writeFile(join(root,'owner.json'),'private-owner');await writeFile(join(root,'app.js'),'ghp_'+'x'.repeat(30));await symlink('/etc/hosts',join(root,'link'));const result=await inventory(root,true);expect(result.findings.map(f=>f.code)).toEqual(expect.arrayContaining(['private_or_generated_directory','private_filename','possible_credential','symlink_not_allowed']));expect(JSON.stringify(result)).not.toContain('private-owner');expect(JSON.stringify(result.findings)).not.toContain('x'.repeat(30));}finally{await rm(root,{recursive:true,force:true});}
});
it('cannot certify a public release from empty policy or missing evidence',async()=>{
 const root=await mkdtemp(join(tmpdir(),'hexagon-policy-'));try{await writeFile(join(root,'release-policy.json'),'{}');expect(await publicBlockers(root)).toEqual(expect.arrayContaining(['project_license','license_text','private_security_contact','publication_approved','clean_install_evidence','cloud_journey_evidence']));}finally{await rm(root,{recursive:true,force:true});}
});
it('keeps documentation build sections and compiled SDK while rejecting stale Python build output',async()=>{
 const root=await mkdtemp(join(tmpdir(),'hexagon-layout-'));try{
  for(const dir of ['docs/product/en/build','sdk/typescript/dist','sdk/python/build'])await mkdir(join(root,dir),{recursive:true});
  await writeFile(join(root,'docs/product/en/build/tools.md'),'docs');await writeFile(join(root,'sdk/typescript/dist/index.js'),'export {}');
  const audit=await inventory(root,true);expect(audit.files.map(f=>f.path)).toEqual(expect.arrayContaining(['docs/product/en/build/tools.md','sdk/typescript/dist/index.js']));expect(audit.findings).toEqual([{path:'sdk/python/build',code:'private_or_generated_directory'}]);
 }finally{await rm(root,{recursive:true,force:true});}
});

it('rejects test files accidentally copied into a production artifact',async()=>{
 const root=await mkdtemp(join(tmpdir(),'hexagon-tests-'));try{await mkdir(join(root,'runtime'));await writeFile(join(root,'runtime/test_server.py'),'fixture');expect((await inventory(root,true)).findings).toContainEqual({path:'runtime/test_server.py',code:'test_file_in_artifact'});}finally{await rm(root,{recursive:true,force:true});}
});

it('pins every registry lock entry including foreign-platform optional packages',async()=>{
 const lock=JSON.parse(await readFile('package-lock.json','utf8'));
 for(const [path,entry] of Object.entries(lock.packages)){
  if(!path||(entry as {link?:boolean}).link)continue;
  const pkg=entry as {version?:string;resolved?:string;integrity?:string};
  expect(pkg.version,path).toMatch(/^\d+\.\d+\.\d+/);
  if(pkg.resolved?.startsWith('https:'))expect(pkg.integrity,path).toMatch(/^sha(?:256|384|512)-/);
 }
});

it('does not apply SDK archive approval to the distribution or a different repository', async () => {
  const root = await mkdtemp(join(tmpdir(), 'hexagon-sdk-policy-'));
  try {
    await mkdir(join(root, 'sdk/typescript'), { recursive: true });
    await writeFile(join(root, 'sdk/typescript/package.json'), JSON.stringify({version: '0.3.0'}));
    const proof = 'testing/evidence/report.md';
    const policy = {
      repository: 'NexusFox88/Hexagon', tag: 'sdk-v0.3.0', manifest: 'sdk/release/0.3.0.sha256',
      project_license: 'Apache-2.0', private_security_contact: 'https://example.com/security',
      third_party_review_complete: true, artifact_review_complete: true, publication_approved: true,
      repository_and_package_ownership_confirmed: true, clean_install_evidence: proof, cloud_journey_evidence: proof,
    };
    await mkdir(join(root, 'testing/evidence'), { recursive: true });
    await writeFile(join(root, proof), 'example');
    await writeFile(join(root, 'LICENSE'), 'Version 2.0, January 2004');
    const save = () => writeFile(join(root, 'release-policy.json'), JSON.stringify({ github_sdk_archives: policy }));
    await save();
    expect(await publicBlockers(root, 'github_sdk_archives')).toEqual([]);
    expect(await publicBlockers(root)).toContain('publication_approved');
    expect(await publicBlockers(root, 'npm_sdk')).toContain('npm_scope');
    await writeFile(join(root, 'release-policy.json'), JSON.stringify({
      github_sdk_archives: policy, npm_sdk: {...policy, package: '@hexagon_ai/sdk'},
    }));
    expect(await publicBlockers(root, 'npm_sdk')).toEqual([]);
    expect(await publicBlockers(root)).toContain('publication_approved');
    await writeFile(join(root, 'sdk/typescript/package.json'), JSON.stringify({version: '0.4.0'}));
    expect(await publicBlockers(root, 'npm_sdk')).toContain('sdk_scope');
    await writeFile(join(root, 'sdk/typescript/package.json'), JSON.stringify({version: '0.3.0'}));
    policy.repository = 'other/project';
    await save();
    expect(await publicBlockers(root, 'github_sdk_archives')).toContain('sdk_scope');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
