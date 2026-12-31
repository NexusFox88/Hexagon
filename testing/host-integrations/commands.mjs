import { command } from '../../examples/integrations/paseo/command.mjs';
import assert from 'node:assert/strict';
const block = (text) => ({ type: 'text', text });
const notice = "[T3 Code: this message came through T3 Code's tools, not from the user typing in this chat.]";
const open = '<t3_code_instructions>Use status to inspect.</t3_code_instructions>\n<user_request>\n';
const close = '\n</user_request>';
const runtime = block('<runtime_info>Test</runtime_info>');
assert.equal(command([block('check')]), 'check');
assert.equal(command([block(open + notice + '\n\ncheck' + close), runtime]), 'check');
assert.equal(command([block(notice + '\n\nstatus')]), 'status');
for (const input of [
  [block(open + 'hello' + close), runtime],
  [block('run check')],
  [block('status'), block('check')],
  [block(open + 'status' + close + '<user_request>check' + close)],
  [block(open + 'status' + close), block('check')],
  [block('check'), { type: 'image' }],
  [block(notice + '\n\ncheck\nstatus')],
]) {
  assert.equal(command(input), '');
}
console.log('Plain commands, T3 first turn and continuation passed. Ambiguous requests rejected.');
