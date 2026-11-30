/** Parse documentation code only. Never execute snippets or contact services. */
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { marked } from 'marked';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--report')) {
  throw new Error('Usage: node tooling/check-product-doc-code.mjs [--report path]');
}
function markdownFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? markdownFiles(path) : path.endsWith('.md') ? [path] : [];
  }).sort();
}
const snippets = [];
const pageHashes = {};
const languages = new Map([['python', 'python'], ['py', 'python'], ['typescript', 'typescript'], ['ts', 'typescript']]);
for (const path of markdownFiles(join(root, 'docs/product'))) {
  const text = readFileSync(path, 'utf8');
  const page = relative(root, path);
  pageHashes[page] = createHash('sha256').update(text).digest('hex');
  let block = 0;
  marked.walkTokens(marked.lexer(text), token => {
    if (token.type !== 'code') return;
    block++;
    const label = (token.lang ?? '').trim().split(/\s+/)[0];
    const language = languages.get(label);
    if (language) snippets.push({ page, block, language, code: token.text });
  });
}
const python = snippets.filter(s => s.language === 'python');
const parsed = spawnSync('python3', ['-c', `
import ast,json,sys
errors=[]
for snippet in json.load(sys.stdin):
    try:
        ast.parse(snippet['code'])
    except SyntaxError as error:
        errors.append({'page':snippet['page'],'block':snippet['block'],
                       'language':'python','line_in_block':error.lineno,'message':error.msg})
print(json.dumps(errors))
`], { input: JSON.stringify(python), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, timeout: 60000 });
if (parsed.error || parsed.status !== 0) throw new Error(`Python parser failed: ${parsed.error?.message ?? parsed.stderr}`);
const errors = JSON.parse(parsed.stdout);
const typescript = snippets.filter(s => s.language === 'typescript');
for (const snippet of typescript) {
  const source = ts.createSourceFile('snippet.ts', snippet.code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  for (const diagnostic of source.parseDiagnostics) {
    errors.push({ page: snippet.page, block: snippet.block, language: 'typescript',
      line_in_block: source.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line + 1,
      message: ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n') });
  }
}
const report = {
  scope: 'Python/py and TypeScript/ts Markdown code-block syntax only. No name resolution, type checking, execution, dependency, shell/JSON examples, HTTP or cloud verification.',
  pages: Object.keys(pageHashes).length,
  python_blocks: python.length, typescript_blocks: typescript.length,
  python_parser: spawnSync('python3', ['--version'], { encoding: 'utf8' }).stdout.trim(),
  typescript_parser: ts.version,
  errors, passed: errors.length === 0,
};
if (args.length) {
  const target = resolve(root, args[1]);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, JSON.stringify({ ...report, page_sha256: pageHashes,
    blocks: snippets.map(({ code, ...location }) => ({ ...location,
      sha256: createHash('sha256').update(code).digest('hex') })) }, null, 2) + '\n');
}
console.log(JSON.stringify(report, null, 2));
if (!report.passed) process.exitCode = 1;
