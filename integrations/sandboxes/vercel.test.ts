import { APIError, Sandbox } from '@vercel/sandbox';
import { afterEach, expect, it, vi } from 'vitest';
import { VercelConnector } from './vercel.js';

afterEach(() => vi.restoreAllMocks());
const connector = () => new VercelConnector({ project_id: 'prj_test', team_id: 'team_test' }, 'test-token');

it('treats only provider 404 as absence, preserving auth and transport uncertainty', async () => {
  const get = vi.spyOn(Sandbox, 'get');
  get.mockRejectedValueOnce(new APIError(new Response('', { status: 404 })));
  expect(await connector().inspect('owned')).toBeNull();
  for (const failure of [new APIError(new Response('', { status: 401 })), new Error('network')]) {
    get.mockRejectedValueOnce(failure);
    await expect(connector().inspect('owned')).rejects.toBe(failure);
  }
});

it('does not invoke resumable execution APIs for stopped compute', async () => {
  const runCommand = vi.fn();
  vi.spyOn(Sandbox, 'get').mockResolvedValue({ persistent: false, status: 'stopped', runCommand } as unknown as Sandbox);
  await expect(connector().execute('owned', 'echo unsafe-replay')).rejects.toThrow('vercel_sandbox_not_running');
  expect(runCommand).not.toHaveBeenCalled();
  expect(Sandbox.get).toHaveBeenCalledWith(expect.objectContaining({ name: 'owned', resume: false }));
});

it('rejects unsupported egress policy before allocating a resource', async () => {
  const create = vi.spyOn(Sandbox, 'create');
  await expect(connector().create({ operation_id: 'operation', session_id: 'session', timeout_seconds: 60,
    network: { mode: 'allowlist', allowed_hosts: ['example.com'] } })).rejects.toThrow('vercel_network_allowlist_unsupported');
  expect(create).not.toHaveBeenCalled();
});

it.each(['openai-compatible','openai-responses','anthropic-compatible'])('injects upstream credentials only at the provider egress for %s',async provider=>{
 const updateNetworkPolicy=vi.fn().mockResolvedValue(undefined);
 vi.spyOn(Sandbox,'get').mockResolvedValue({status:'running',updateNetworkPolicy} as unknown as Sandbox);
 await connector().configureCredentialAccess('owned',{mode:'unrestricted',allowed_hosts:[]},[{base_url:'https://model.example.com/v1',credential:'test-key',provider}]);
 const path=provider==='openai-compatible'?'/v1/chat/completions':provider==='openai-responses'?'/v1/responses':'/v1/messages';
 const headers=provider==='anthropic-compatible'?{'x-api-key':'test-key'}:{authorization:'Bearer test-key'};
 expect(updateNetworkPolicy).toHaveBeenCalledWith({allow:{'model.example.com':[{match:{path:{exact:path},method:['POST']},transform:[{headers}]}],'*':[]}},expect.anything());
 await expect(connector().configureCredentialAccess('owned',{mode:'unrestricted',allowed_hosts:[]},[{base_url:'http://model.example.com',credential:'test-key',provider}])).rejects.toThrow('invalid_native_access_binding');
});
