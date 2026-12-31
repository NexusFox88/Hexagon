// One operator-bound task per profile. A prompt never selects a command, tenant or token.
import { command } from './command.mjs';
import { history } from './history.mjs';
import { Readable, Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { isAbsolute } from 'node:path';
import { AgentSideConnection, PROTOCOL_VERSION, ndJsonStream } from '@agentclientprotocol/sdk';

export function serve(binding, store, input = process.stdin, output = process.stdout) {
  const sessions = new Map();
  const directories = new Map();
  const update = (conn, sessionId, sessionUpdate, text) =>
    conn.sessionUpdate({ sessionId, update: { sessionUpdate, content: { type: 'text', text } } });
  return new AgentSideConnection(
    (connection) => ({
      async initialize({ protocolVersion }) {
        if (!Number.isInteger(protocolVersion) || protocolVersion < PROTOCOL_VERSION)
          throw new Error('Unsupported ACP version');
        return {
          protocolVersion: PROTOCOL_VERSION,
          agentCapabilities: { loadSession: true, promptCapabilities: {} },
          agentInfo: { name: 'hexagon', version: '0.3.0' },
        };
      },
      async newSession({ cwd }) {
        // No client-supplied MCP servers are started.
        const sessionId = store.create(cwd, await binding());
        directories.set(sessionId, cwd);
        sessions.set(sessionId, null);
        return { sessionId };
      },
      async loadSession({ sessionId, cwd }) {
        if (sessions.get(sessionId)) throw new Error('Session is busy');
        store.verify(sessionId, cwd, await binding());
        for (const turn of store.turns(sessionId)) {
          await update(connection, sessionId, 'user_message_chunk', turn.verb);
          if (turn.answer) await update(connection, sessionId, 'agent_message_chunk', turn.answer);
        }
        directories.set(sessionId, cwd);
        sessions.set(sessionId, null);
        return {};
      },
      async prompt({ sessionId, prompt }) {
        if (sessions.get(sessionId) !== null) throw new Error('Unknown or busy session');
        const controller = new AbortController();
        sessions.set(sessionId, controller);
        try {
          const verb = command(prompt);
          if (!['check', 'status', 'help'].includes(verb)) throw new Error('Expected check, status or help');
          const assignment = await binding();
          store.verify(sessionId, directories.get(sessionId), assignment);
          const seq = store.begin(sessionId, verb);
          let text = 'Send "check" to run the configured check or "status" to inspect its receipt.';
          if (verb === 'check' || verb === 'status') {
            try {
              const { job, id, intent, review, execute } = assignment;
              const op = job.operation(id);
              const result =
                verb === 'status' || controller.signal.aborted
                  ? await op.read()
                  : await op.perform(intent, (grant) => execute(grant, controller.signal), review);
              text = 'Check status: ' + (result?.state ?? 'not started') + '.';
            } catch {
              text = 'Unable to confirm the check. Use "status" before taking any further action.';
            }
          }
          if (controller.signal.aborted) return { stopReason: 'cancelled' };
          store.complete(seq, text);
          await update(connection, sessionId, 'agent_message_chunk', text);
          return { stopReason: 'end_turn' };
        } finally {
          sessions.set(sessionId, null);
        }
      },
      async cancel({ sessionId }) {
        sessions.get(sessionId)?.abort();
      },
    }),
    ndJsonStream(Writable.toWeb(output), Readable.toWeb(input)),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!isAbsolute(process.argv[2])) throw new Error('Expected an operator-owned module path');
  const { default: binding } = await import(pathToFileURL(process.argv[2]).href);
  serve(binding, history(process.argv[3]));
}
