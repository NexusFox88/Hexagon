// The operator binds one authorized task. Tool arguments never select work, credentials or a tenant.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { invoke, tools } from './checks.mjs';
export { invoke, registerOpenClaw } from './checks.mjs';

export function goose(bind) {
  const server = new McpServer({ name: 'hexagon-check', version: '0.3.0' });
  for (const [name, description, write] of tools)
    server.registerTool(
      name,
      { description, inputSchema: {}, annotations: { readOnlyHint: !write, destructiveHint: write } },
      async (_args, extra) => {
        try {
          return await invoke(bind, write, extra.signal, () => {});
        } catch {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Check unavailable. Inspect the receipt.' }],
          };
        }
      },
    );
  return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!isAbsolute(process.argv[2])) throw new Error('Set a trusted server binding');
  const { default: bind } = await import(pathToFileURL(process.argv[2]).href);
  await goose(bind).connect(new StdioServerTransport());
}
