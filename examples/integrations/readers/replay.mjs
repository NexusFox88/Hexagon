import { createHash } from 'node:crypto';
const digest = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');

// Keep private deltas only in the authorized client. Rebuild from committed rows after restart.
export function replay(run, events) {
  const seen = new Map(),
    tools = new Map();
  let after = 0,
    complete = false,
    text = '';
  for (const e of events) {
    if (e.run !== run || !Number.isSafeInteger(e.seq) || e.seq < 1) throw new Error('invalid_stream');
    const signature = digest(e.type, e.toolCallId, e.delta);
    if (seen.has(e.seq)) {
      if (seen.get(e.seq) !== signature) throw new Error('conflicting_replay');
      continue;
    }
    if (e.seq !== after + 1 || complete) throw new Error('history_gap');
    seen.set(e.seq, signature);
    after = e.seq;
    if (e.type === 'TEXT_MESSAGE_CONTENT') text += e.delta;
    if (e.type === 'TOOL_CALL_START') {
      if (!e.toolCallId || tools.has(e.toolCallId)) throw new Error('ambiguous_call');
      tools.set(e.toolCallId, { args: '', closed: false });
    }
    if (e.type === 'TOOL_CALL_ARGS' || e.type === 'TOOL_CALL_END') {
      const tool = tools.get(e.toolCallId);
      if (!tool || tool.closed) throw new Error('invalid_call');
      if (e.type === 'TOOL_CALL_ARGS') tool.args += e.delta;
      else tool.closed = true;
    }
    if (e.type === 'RUN_FINISHED') {
      if ([...tools.values()].some((t) => !t.closed)) throw new Error('incomplete_call');
      complete = true;
    }
  }
  return { after, complete, text, tools };
}

// Only trusted application receipts count. Reject arbitrary telemetry that resembles a call.
// Hash stable opaque IDs, omit all prompts, argument bytes, response bodies, paths and costs.
export function project(scope, events) {
  if (!scope.tenant || !scope.run || !scope.session) throw new Error('missing_scope');
  const session = digest(scope.tenant, scope.session),
    run = digest(session, scope.run);
  const calls = new Map(),
    approvedNames = new Set(['lookup', 'write', 'test']);
  for (const e of events) {
    if (e.tenant !== scope.tenant || e.run !== scope.run) throw new Error('wrong_scope');
    if (!['requested', 'executed'].includes(e.kind)) continue;
    if (!e.callId || !approvedNames.has(e.tool)) throw new Error('invalid_tool_record');
    const id = digest(run, e.callId);
    const old = calls.get(id);
    if (old && old.tool !== e.tool) throw new Error('conflicting_tool');
    if (e.kind === 'executed') {
      if (!e.receipt) throw new Error('missing_receipt');
      const receipt = digest(run, e.receipt);
      if (old?.receipt && old.receipt !== receipt) throw new Error('conflicting_receipt');
      if ([...calls.values()].some((c) => c.receipt === receipt && c.id !== id))
        throw new Error('reused_receipt');
      calls.set(id, { id, tool: e.tool, receipt });
    } else if (!old) calls.set(id, { id, tool: e.tool, receipt: null });
  }
  const list = [...calls.values()];
  return {
    session,
    run,
    parent: scope.parent ? digest(session, scope.parent) : null,
    pullRequest: scope.pr ? digest(scope.tenant, scope.pr) : null,
    calls: list,
    unconfirmed: list.filter((c) => !c.receipt).length,
    order: list.filter((c) => c.receipt).map((c) => c.tool),
  };
}

// Open Design's structured diagnostics can be useful without forwarding stderr or the prompt.
export function failure(scope, event) {
  const {session,run}=project(scope,[]);
  const reason=event.rpc_close_reason;
  const supported=['signal','cancel_requested','stream_error','fatal_rpc_error','empty_output'];
  return {session,run,reason:supported.includes(reason)?reason:'unknown',
    outputSeen:event.user_visible_output_seen===true};
}
