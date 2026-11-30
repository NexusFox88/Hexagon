/** Repository documentation targets and fragments; no network or product calls. */
import { marked } from 'marked';
import { readFileSync, readdirSync, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
function inlineText(tokens = []) {
  return tokens.map(token => token.tokens ? inlineText(token.tokens)
    : token.type === 'html' ? '' : token.text ?? '').join('');
}
function headingSlug(text) {
  // Explicit local convention; final site/GitHub rendering is verified separately.
  return text.toLowerCase().replace(/[^\p{L}\p{N}\p{M}_\-\s]/gu, '').replace(/\s/g, '-');
}
function inspect(text) {
  const anchors = new Set(), headings = new Set(), links = [], unsupported = [];
  marked.walkTokens(marked.lexer(text), token => {
    if (token.type === 'heading') {
      const base = headingSlug(inlineText(token.tokens));
      let slug = base, suffix = 0;
      while (headings.has(slug)) slug = `${base}-${++suffix}`;
      headings.add(slug); anchors.add(slug);
    }
    if (token.type === 'link' || token.type === 'image') links.push(token.href);
    if (token.type === 'html') {
      for (const tag of token.text.matchAll(/<[a-z][^>]*>/gi)) {
        for (const attr of tag[0].matchAll(/\b(id|name|href|src|srcset)\s*=\s*(["'])(.*?)\2/gi)) {
          const name = attr[1].toLowerCase(), value = attr[3];
          if (name === 'id' || name === 'name') anchors.add(value);
          else if (name === 'srcset' && /[,\s]/.test(value)) unsupported.push(`Multi-candidate srcset: ${value}`);
          else links.push(value);
        }
      }
    }
  });
  return { anchors, links, unsupported };
}
function markdownFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? markdownFiles(path) : entry.name.endsWith('.md') ? [path] : [];
  });
}
if (process.argv.includes('--self-test')) {
  const result = inspect('# Repeat\n# Repeat\n# Repeat-1\n\n[one](#repeat-1)\n[ref][r]\n\n[r]: other.md#title\n\n```md\n# Fake\n[bad](missing.md)\n```\n\n<a id="explicit"></a><img src="pic.svg">\n\n## A **bold** `code` title\n');
  assert.deepEqual([...result.anchors], ['repeat', 'repeat-1', 'repeat-1-1', 'explicit', 'a-bold-code-title']);
  assert.deepEqual(result.links, ['#repeat-1', 'other.md#title', 'pic.svg']);
  assert.equal(headingSlug('\u4e2d\u6587 \u6807\u9898 / API'), '\u4e2d\u6587-\u6807\u9898--api');
  assert.equal(inspect('~~~md\n[bad](missing.md)\n~~~').links.length, 0);
  assert.equal(inspect('<picture><source srcset="a.svg 1x, b.svg 2x"></picture>').unsupported.length, 1);
  console.log('Link parser fixtures passed: repeated headings, inline formatting, reference links, HTML anchors/assets, code fences, Unicode and unsupported srcset.');
} else {
  const pages = [...markdownFiles(resolve(root, 'docs/product')), resolve(root, 'README.md'), resolve(root, 'README.zh-CN.md')];
  const cache = new Map(), errors = [], unsupported = [];
  let localTargets = 0, fragments = 0, externalTargets = 0;
  const read = path => {
    if (!cache.has(path)) cache.set(path, inspect(readFileSync(path, 'utf8')));
    return cache.get(path);
  };
  for (const page of pages) {
    const data = read(page), source = relative(root, page);
    unsupported.push(...data.unsupported.map(message => ({ source, message })));
    for (const target of data.links) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target)) { externalTargets++; continue; }
      const hash = target.indexOf('#');
      const rawPath = (hash < 0 ? target : target.slice(0, hash)).split('?')[0];
      let destination, fragment;
      try {
        destination = rawPath ? resolve(dirname(page), decodeURIComponent(rawPath)) : page;
        fragment = hash < 0 ? '' : decodeURIComponent(target.slice(hash + 1));
      } catch { errors.push({ source, target, error: 'Invalid URL encoding' }); continue; }
      localTargets++;
      if (!existsSync(destination)) { errors.push({ source, target, error: 'Missing target' }); continue; }
      if (!fragment) continue;
      if (!statSync(destination).isFile() || extname(destination) !== '.md') {
        unsupported.push({ source, target, message: 'Fragment on non-Markdown target requires separate rendering check' });
        continue;
      }
      fragments++;
      if (!read(destination).anchors.has(fragment)) errors.push({ source, target, error: 'Missing local heading/explicit anchor' });
    }
  }
  const report = {
    scope: 'Markdown/reference links and quoted HTML href/src/single srcset from product docs and root READMEs; local file existence and explicit/normalized-heading fragments. No external requests, final-renderer parity, visual, content or executable-example acceptance.',
    heading_policy: 'Lowercase Unicode letters/numbers/marks, underscore/hyphen and whitespace; remove other punctuation; replace whitespace by hyphens; suffix repeated headings. Final site must preserve or explicitly map these IDs.',
    pages: pages.length, local_targets: localTargets, checked_fragments: fragments, external_targets_not_requested: externalTargets,
    errors, unsupported, passed: errors.length === 0 && unsupported.length === 0,
  };
  const index = process.argv.indexOf('--report');
  if (index >= 0) {
    if (!process.argv[index + 1]) throw Error('--report requires a path');
    const output = resolve(process.argv[index + 1]); mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  }
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.passed ? 0 : 1;
}
