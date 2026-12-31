import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

// Resolve only the self-hosted administrator's binding, never agent config or wake text.
async function backend() {
  const path = process.env.HEXAGON_PAPERCLIP_BINDING;
  if (!path || !isAbsolute(path)) throw new Error('Missing server binding');
  const { default: bind } = await import(pathToFileURL(path).href);
  if (typeof bind !== 'function') throw new Error('Invalid server binding');
  return bind;
}
function failed(errorCode) {
  return {
    exitCode: 1,
    signal: null,
    timedOut: false,
    errorCode,
    errorMessage: 'Check the task receipt before retrying.',
  };
}
export function createServerAdapter() {
  return {
    type: 'hexagon',
    label: 'Hexagon',
    models: [],
    agentConfigurationDoc:
      'Configure an assignment resolver on the self-hosted server. Only assigned tasks can run.',
    async testEnvironment() {
      const installed = await backend().then(
        () => true,
        () => false,
      );
      return {
        adapterType: 'hexagon',
        testedAt: new Date().toISOString(),
        status: installed ? 'pass' : 'fail',
        checks: [
          {
            code: 'binding',
            level: installed ? 'info' : 'error',
            message: installed ? 'Server binding loaded.' : 'Missing server binding.',
          },
        ],
      };
    },
    async execute({ agent, context, signal, onCancellationReady, onProviderStopped }) {
      const task = context?.issueId ?? context?.taskId;
      if (context?.taskId && context.taskId !== task) return failed('ambiguous_assignment');
      if (!agent?.companyId || !agent.id || typeof task !== 'string' || !task)
        return failed('missing_assignment');
      try {
        const bind = await backend();
        const { job, id, intent, review, execute, cleanup } = await bind({
          company: agent.companyId,
          agent: agent.id,
          task,
        });
        if (
          typeof id !== 'string' ||
          !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,87}$/.test(id) ||
          id.startsWith('cleanup_') ||
          !intent ||
          typeof execute !== 'function'
        )
          return failed('invalid_assignment');
        await onCancellationReady?.();
        signal?.throwIfAborted();
        const result = await job.operation(id).perform(intent, (grant) => execute(grant, signal), review);
        if (result.state !== 'applied') return failed('effect_' + result.state);
        await onProviderStopped?.();
        if (cleanup) {
          const release = await job
            .operation('cleanup_' + id)
            .perform(intent, (grant) => cleanup(grant, signal));
          if (release.state !== 'applied') return failed('cleanup_pending');
        }
        return {
          exitCode: 0,
          signal: null,
          timedOut: false,
          summary: 'The assigned check has a confirmed receipt.',
        };
      } catch {
        return failed('assignment_unconfirmed');
      }
    },
  };
}
