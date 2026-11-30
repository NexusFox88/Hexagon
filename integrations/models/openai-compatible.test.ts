import {afterEach,expect,it,vi} from 'vitest';
import {openaiModelConnection} from './openai-compatible.js';
import {openCodeRequest} from '../harnesses/opencode.js';
import {piAdapter} from '../harnesses/pi.js';
afterEach(()=>vi.unstubAllGlobals());
it.each(['https://provider.test','https://provider.test/v1/'])('validates Chat Completions with bearer credentials at %s',async base_url=>{
 const fetch=vi.fn().mockResolvedValue(new Response(JSON.stringify({choices:[{message:{role:'assistant',content:'OK'}}]})));vi.stubGlobal('fetch',fetch);
 await openaiModelConnection.validate({base_url,model:'test'},'account-key');
 const [url,request]=fetch.mock.calls[0]!;expect(url).toBe('https://provider.test/v1/chat/completions');expect(request.headers.Authorization).toBe('Bearer account-key');expect(request.redirect).toBe('error');
});
it('rejects successful HTTP responses that are not Chat Completions',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('{"content":[]}')));await expect(openaiModelConnection.validate({base_url:'https://provider.test',model:'test'},'key')).rejects.toThrow('model_response_invalid');
});
it('selects native OpenAI wire implementations without altering the user model name',()=>{
 const model={base_url:'https://model.test',model:'deepseek-ai/model',provider:'openai-compatible',credential:'fixture-model-key'};
 const oc=openCodeRequest('run','hello',model);const config=JSON.parse(oc.env.OPENCODE_CONFIG_CONTENT!);expect(config.provider.hexagon.npm).toBe('@ai-sdk/openai-compatible');expect(config.model).toBe('hexagon/deepseek-ai/model');expect(oc.command.join(' ')).not.toContain(model.credential);
 const pi=piAdapter.invocation('run','hello',model);const meta=JSON.parse(pi.env.HEXAGON_MODEL_CONFIG!);expect(meta.provider).toBe('openai-compatible');expect(meta.base_url).toBe('https://model.test/v1');
});
