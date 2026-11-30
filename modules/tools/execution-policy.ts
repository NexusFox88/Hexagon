import {z} from 'zod';
import {toolOperations} from './adapters.js';
import {ExecutionError} from '../execution/runs.js';

export const toolExecution = z.object({
  location:z.enum(['sandbox','control_plane']),
  credential_mode:z.enum(['provider_native','sandbox']).default('provider_native'),
}).strict();
export const legacyToolExecution={location:'control_plane',credential_mode:'provider_native'} as const;
export function validateToolExecution(connection:any) {
  const policy=toolExecution.parse(connection.execution??legacyToolExecution);
  if(policy.location==='control_plane')return policy;
  const anonymous=connection.provider==='mcp-remote'&&connection.config.authentication==='none';
  if(!anonymous&&policy.credential_mode!=='sandbox')throw new ExecutionError('tool_native_credentials_unsupported',409);
  if(Object.values(toolOperations(connection.provider,connection.config)).some(op=>op.approval))throw new ExecutionError('tool_sandbox_approval_unsupported',409);
  return policy;
}
