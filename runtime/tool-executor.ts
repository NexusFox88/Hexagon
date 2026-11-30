/** Sandbox-local execution reuses the same SaaS, HTTP and MCP adapters. */
import {executeTool,toolOperations} from '../modules/tools/adapters.js';
import {validToolArguments} from '../integrations/tools/http-json.js';
import {validMcpArguments} from '../integrations/mcp/remote.js';

export async function executeLocalTool(input:{provider:string;config:Record<string,unknown>;credential:string;operation:string;arguments:Record<string,unknown>;id:string}) {
  const op=toolOperations(input.provider,input.config)[input.operation];
  if(!op||op.approval)throw new Error('tool_operation_not_preapproved');
  if(!(input.provider==='mcp-remote'?validMcpArguments:validToolArguments)(op.input_schema,input.arguments))throw new Error('tool_arguments_invalid');
  const value=await executeTool(input.provider,input.config,input.credential,input.operation,input.arguments,input.id);
  const result=input.provider==='mcp-remote'?value:{content:[{type:'text',text:JSON.stringify(value)}]};
  return result;
}
let source='';
for await(const chunk of process.stdin){source+=chunk;if(source.length>2*1024*1024)throw new Error('tool_input_too_large');}
try { process.stdout.write(JSON.stringify(await executeLocalTool(JSON.parse(source)))); }
catch { process.stdout.write(JSON.stringify({isError:true,content:[{type:'text',text:'Tool execution failed or its remote outcome is unknown. Do not blindly repeat writes.'}]})); }
