/** Source-derived signatures and inferred returns; never calls the SDK. */
import ts from 'typescript';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const sourcePath=resolve(root,'sdk/typescript/index.ts');
const config=ts.readConfigFile(resolve(root,'sdk/typescript/tsconfig.json'),ts.sys.readFile);
if(config.error)throw Error(ts.flattenDiagnosticMessageText(config.error.messageText,'\n'));
const parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,resolve(root,'sdk/typescript'));
const program=ts.createProgram(parsed.fileNames,parsed.options),checker=program.getTypeChecker();
const source=program.getSourceFile(sourcePath);
const client=source.statements.find(n=>ts.isClassDeclaration(n)&&n.name?.text==='Hexagon');
const members=client.members.filter(n=>(ts.isMethodDeclaration(n)||ts.isConstructorDeclaration(n))&&!n.modifiers?.some(m=>m.kind===ts.SyntaxKind.PrivateKeyword));
const navigation=JSON.parse(readFileSync(resolve(root,'tooling/sdk-reference-map.json'),'utf8'));
const mapped=new Map(Object.values(navigation.methods).map(entry=>[entry.typescript,entry.group]));
if(mapped.size!==Object.keys(navigation.methods).length)throw Error('Duplicate TypeScript navigation method');
const methodName=n=>ts.isConstructorDeclaration(n)?'constructor':n.name.getText(source);
const actual=new Set(members.map(methodName));
const missing=[...actual].filter(name=>!mapped.has(name)),stale=[...mapped.keys()].filter(name=>!actual.has(name));
if(missing.length||stale.length)throw Error(`SDK navigation mismatch: missing=${missing}, stale=${stale}`);
function methodLinks(name,lang){
 const group=navigation.groups[mapped.get(name)];
 const example=(group.example_overrides?.typescript??group.example)[lang].replaceAll('{sdk}','typescript').replaceAll('{extension}','ts');
 const labels=lang==='en'?['Contract/errors','Example']:['\u5951\u7ea6\u4e0e\u9519\u8bef','\u793a\u4f8b'];
 return `[${labels[0]}](${group.contract}) · [${labels[1]}](${example})`;
}
const clean=s=>s.replace(/\s+/g,' ').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('|','&#124;');
for(const lang of ['en','zh-CN']){
 const path=resolve(root,`docs/product/${lang}/reference/typescript.md`),text=readFileSync(path,'utf8');
 const rows=['<!-- ts-methods:begin -->','',lang==='en'?'| Declaration | Inferred return | Call context |':'| \u58f0\u660e | \u63a8\u65ad\u8fd4\u56de\u7c7b\u578b | \u8c03\u7528\u4e0a\u4e0b\u6587 |','| --- | --- | --- |'];
 for(const n of members){
  const head=n.getText(source).slice(0,n.body.getStart(source)-n.getStart(source)).trim();
  const signature=checker.getSignatureFromDeclaration(n);
  const result=ts.isConstructorDeclaration(n)?'Hexagon':checker.typeToString(checker.getReturnTypeOfSignature(signature),n,ts.TypeFormatFlags.NoTruncation);
  rows.push(`| <code>${clean(head)}</code> | <code>${clean(result)}</code> | ${methodLinks(methodName(n),lang)} |`);
 }
 rows.push('','<!-- ts-methods:end -->');
 const start=text.indexOf('<!-- ts-methods:begin -->'),end=text.indexOf('<!-- ts-methods:end -->')+'<!-- ts-methods:end -->'.length;
 if(start<0||end<0)throw Error('Missing generated section');
 writeFileSync(path,text.slice(0,start)+rows.join('\n')+text.slice(end));
}
console.log(`Indexed ${members.length} TypeScript public methods/constructors in both languages`);
