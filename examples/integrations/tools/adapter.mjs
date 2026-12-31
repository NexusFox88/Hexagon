// The operator binds one authorized task. Tool arguments never select work, credentials or a tenant.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

const tools = [
  ['check_status', 'Read the receipt for the assigned check.', false],
  ['run_check', 'Start the assigned check once. A pending receipt requires review.', true],
];
export async function invoke(bind, write, signal, assertCurrent) {
  const guard = () => {
    signal?.throwIfAborted();
    assertCurrent();
  };
  guard();
  const { job, id, intent, review, execute } = await bind();
  const op = job.operation(id);
  guard();
  const result = write
    ? await op.perform(
        intent,
        (grant) => {
          guard();
          return execute(grant, signal, guard);
        },
        review,
      )
    : await op.read();
  guard();
  return { content: [{ type: 'text', text: result?.state ?? 'not_started' }] };
}

export function registerOpenClaw(api, bind) {
  for (const [name, description, write] of tools) {
    api.registerTool(
      {
        contextVersion: 2,
        create(context) {
          if (context.senderIsOwner !== true || typeof context.assertInvocationCurrent !== 'function')
            return null;
          return {
            name,
            label: description,
            description,
            parameters: { type: 'object', properties: {}, additionalProperties: false },
            async execute(_callId, _args, signal) {
              try {
                return await invoke(bind, write, signal, () => context.assertInvocationCurrent());
              } catch {
                return {
                  isError: true,
                  content: [{ type: 'text', text: 'Check unavailable. Inspect the receipt.' }],
                };
              }
            },
          };
        },
      },
      { name, optional: true },
    );
  }
}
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
