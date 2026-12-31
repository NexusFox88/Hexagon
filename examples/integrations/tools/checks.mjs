// OpenClaw loads this module synchronously. Keep the MCP transport in its own entry point.
export const tools = [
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
