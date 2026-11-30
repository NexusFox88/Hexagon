"""Update source-derived Python signatures in both reference pages; no SDK calls."""
import ast
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'sdk/python/hexagon/__init__.py'
BEGIN = '<!-- python-methods:begin -->'
END = '<!-- python-methods:end -->'
tree = ast.parse(SOURCE.read_text())
client = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'Hexagon')
methods = [n for n in client.body if isinstance(n, ast.FunctionDef) and (not n.name.startswith('_') or n.name == '__init__')]
navigation = json.loads((ROOT / 'tooling/sdk-reference-map.json').read_text())
actual = {node.name for node in methods}
mapped = set(navigation['methods'])
if actual != mapped:
    raise ValueError(f'SDK navigation mismatch: missing={actual-mapped}, stale={mapped-actual}')

def method_links(name, language):
    group = navigation['groups'][navigation['methods'][name]['group']]
    example = group.get('example_overrides', {}).get('python', group['example'])[language]
    example = example.replace('{sdk}', 'python').replace('{extension}', 'py')
    labels = ('\u5951\u7ea6\u4e0e\u9519\u8bef', '\u793a\u4f8b') if language == 'zh-CN' else ('Contract/errors', 'Example')
    return f'[{labels[0]}]({group["contract"]}) · [{labels[1]}]({example})'

for language in ('en', 'zh-CN'):
    page = ROOT / 'docs/product' / language / 'reference/python.md'
    zh = language == 'zh-CN'
    lines = [BEGIN, '', '| '+('\u7b7e\u540d\uff08\u7701\u7565 self/cls\uff09 | HTTP \u6620\u5c04\uff0f\u8fd4\u56de\u65b9\u5f0f | \u8c03\u7528\u4e0a\u4e0b\u6587' if zh else 'Signature (self/cls omitted) | HTTP mapping / return mode | Call context')+' |', '| --- | --- | --- |']
    for node in methods:
        args = node.args
        signature = ast.unparse(args)
        for prefix in ('self, ', 'cls, '):
            if signature.startswith(prefix): signature = signature[len(prefix):]
        if signature in ('self','cls'): signature = ''
        route = None
        for call in ast.walk(node):
            if isinstance(call, ast.Call) and isinstance(call.func, ast.Attribute) and call.func.attr in ('request','_open') and len(call.args)>=2:
                method = call.args[0].value if isinstance(call.args[0], ast.Constant) else ast.unparse(call.args[0])
                route = f'`{method}` `{ast.unparse(call.args[1])}`'
                break
        if node.name == '__init__': route = 'Hexagon \u5b9e\u4f8b\uff1b\u4e0d\u53d1\u9001 HTTP \u8bf7\u6c42' if zh else 'Hexagon instance; no HTTP request'
        if node.name == 'local': route = '\u672c\u5730\u53d1\u73b0 → Hexagon \u5b9e\u4f8b' if zh else 'Local discovery → Hexagon instance'
        if node.name == 'request': route = 'JSON \u89e3\u7801\u503c\uff1b204 → None' if zh else 'JSON-decoded value; 204 → None'
        if node.name == 'download_artifact': route += '; bytes'
        if node.name == 'stream': route += '; generator[dict]'
        lines.append(f'| `{node.name}({signature})` | {route or "See source"} | {method_links(node.name, language)} |')
    lines.extend(['', END])
    text=page.read_text(); left=text.index(BEGIN);right=text.index(END)+len(END)
    page.write_text(text[:left]+'\n'.join(lines)+text[right:])
print(f'Indexed {len(methods)} Python methods in both languages; no network requests')
