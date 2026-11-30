import {afterEach,expect,it,vi} from 'vitest';
import {responsesModelConnection} from './openai-responses.js';
import {openCodeRequest} from '../harnesses/opencode.js';
import {piAdapter} from '../harnesses/pi.js';
afterEach(()=>vi.unstubAllGlobals());
it.each(['https://provider.test','https://provider.test/v1/'])('validates Responses with bearer credentials at %s',async base_url=>{
 const fetch=vi.fn().mockResolvedValue(new Response(JSON.stringify({object:'response',status:'completed',output:[{type:'message',content:[{type:'output_text',text:'OK'}]}]})));vi.stubGlobal('fetch',fetch);
 await responsesModelConnection.validate({base_url,model:'test'},'account-key');
 const [url,request]=fetch.mock.calls[0]!;expect(url).toBe('https://provider.test/v1/responses');expect(request.headers.Authorization).toBe('Bearer account-key');expect(request.redirect).toBe('error');
});
it('rejects successful HTTP responses that are not Responses',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('{"content":[]}')));await expect(responsesModelConnection.validate({base_url:'https://provider.test',model:'test'},'key')).rejects.toThrow('model_response_invalid');
});
it('selects native OpenAI wire implementations without altering the user model name',()=>{
 const model={base_url:'https://model.test',model:'deepseek-ai/model',provider:'openai-responses',credential:'fixture-model-key'};
 const oc=openCodeRequest('run','hello',model);const config=JSON.parse(oc.env.OPENCODE_CONFIG_CONTENT!);expect(config.provider.hexagon.npm).toBe('@ai-sdk/openai');expect(config.model).toBe('hexagon/deepseek-ai/model');expect(oc.command.join(' ')).not.toContain(model.credential);
 const pi=piAdapter.invocation('run','hello',model);const meta=JSON.parse(pi.env.HEXAGON_MODEL_CONFIG!);expect(meta.provider).toBe('openai-responses');expect(meta.base_url).toBe('https://model.test/v1');
});
