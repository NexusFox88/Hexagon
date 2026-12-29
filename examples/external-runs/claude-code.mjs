// Supply a lazy function that yields parsed stream-json records from your CLI.
export function project(event) {
  if (event.type === 'result') return { type: event.is_error ? 'cli.failed' : 'cli.result' };
  if (!['assistant', 'user'].includes(event.type)) return null;
  const parts = event.message?.content;
  if (!Array.isArray(parts)) return null;
  if (parts.some((part) => part.type === 'tool_use')) return { type: 'cli.tool_call' };
  if (parts.some((part) => part.type === 'tool_result')) return { type: 'cli.tool_result' };
  return null;
}

export async function record(client, jobId, stream) {
  const job = await client.track('claude-code', jobId);
  await job.capture(stream, { mapper: project });
  // The owner must check the process result before finishing or requesting review.
  return job.id;
}
