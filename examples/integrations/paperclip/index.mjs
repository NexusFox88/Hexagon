import { createHash } from 'node:crypto';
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
    errorMessage:
      errorCode === 'effect_waiting'
        ? 'Waiting for owner approval. Wake this task after the decision.'
        : errorCode === 'effect_active' || errorCode === 'cleanup_pending' || errorCode === 'handoff_pending'
          ? 'Check the worker and reconcile its receipt before waking this task.'
          : 'Check the task receipt before retrying.',
  };
}
// Only an operator can select this origin. Keep the heartbeat JWT out of the binding.
function boardClient(origin, { agent, task, runId, authToken, signal }) {
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(url.hostname))) ||
    !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(task) ||
    !runId ||
    !authToken
  )
    throw new Error('Invalid board scope');
  return async (reviewer) => {
    const update = Boolean(reviewer);
    const timeout = AbortSignal.timeout(10000);
    const response = await fetch(new URL('/api/issues/' + task, url), {
      redirect: 'error',
      method: update ? 'PATCH' : 'GET',
      headers: {
        Authorization: 'Bearer ' + authToken,
        'X-Paperclip-Run-Id': runId,
        'Content-Type': 'application/json',
      },
      body: update
        ? JSON.stringify({ status: 'in_review', assigneeUserId: reviewer, assigneeAgentId: null })
        : undefined,
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new Error('Board request failed');
    const issue = await response.json();
    if (
      issue.id !== task ||
      issue.companyId !== agent.companyId ||
      (update
        ? issue.assigneeUserId !== reviewer || issue.assigneeAgentId != null
        : issue.assigneeAgentId !== agent.id) ||
      (!update && issue.executionRunId !== runId) ||
      (issue.checkoutRunId && issue.checkoutRunId !== runId) ||
      (update ? issue.status !== 'in_review' : !['todo', 'in_progress'].includes(issue.status))
    )
      throw new Error('Board assignment changed');
    if (!update) return;
    const history = await fetch(new URL('/api/issues/' + task + '/activity', url), {
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + authToken, 'X-Paperclip-Run-Id': runId },
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!history.ok) throw new Error('Board history unavailable');
    const rows = (await history.json()).filter(
      (row) =>
        row.companyId === agent.companyId &&
        row.entityType === 'issue' &&
        row.entityId === task &&
        row.agentId === agent.id &&
        row.runId === runId &&
        row.action === 'issue.updated' &&
        row.details?.status === 'in_review' &&
        row.details.assigneeUserId === reviewer,
    );
    if (rows.length !== 1 || !rows[0].id) throw new Error('Board receipt unavailable');
    return { outcome: 'applied', receipt_id: rows[0].id, stop_id: runId };
  };
}

export function createServerAdapter() {
  const origin = process.env.HEXAGON_PAPERCLIP_REVIEW_ORIGIN;
  return {
    type: 'hexagon',
    label: 'Hexagon',
    supportsLocalAgentJwt: Boolean(origin),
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
    async execute({
      agent,
      context,
      runId,
      authToken,
      signal,
      onDispatch,
      onCancellationReady,
      onProviderStopped,
    }) {
      const task = context?.issueId ?? context?.taskId;
      if (context?.taskId && context.taskId !== task) return failed('ambiguous_assignment');
      if (!agent?.companyId || !agent.id || typeof task !== 'string' || !task)
        return failed('missing_assignment');
      try {
        const board = origin ? boardClient(origin, { agent, task, runId, authToken, signal }) : null;
        if (board) await board();
        const bind = await backend();
        const { job, id, intent, review, execute, cleanup, reviewerUserId } = await bind({
          company: agent.companyId,
          agent: agent.id,
          task,
        });
        if (
          typeof id !== 'string' ||
          !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,87}$/.test(id) ||
          id.startsWith('cleanup_') ||
          id.startsWith('handoff_') ||
          (board && (typeof reviewerUserId !== 'string' || !reviewerUserId.trim())) ||
          !intent ||
          typeof execute !== 'function'
        )
          return failed('invalid_assignment');
        await onCancellationReady?.();
        signal?.throwIfAborted();
        // A wake may only read an old receipt. Mark dispatch inside the one winning grant.
        const result = await job.operation(id).perform(
          intent,
          (grant) => {
            signal?.throwIfAborted();
            onDispatch?.();
            return execute(grant, signal);
          },
          review,
        );
        if (result.state !== 'applied') return failed('effect_' + result.state);
        await onProviderStopped?.();
        if (cleanup) {
          const release = await job
            .operation('cleanup_' + id)
            .perform(intent, (grant) => cleanup(grant, signal));
          if (release.state !== 'applied') return failed('cleanup_pending');
        }
        if (board) {
          // Keep a lost board acknowledgement separate from the underlying business effect.
          await board();
          const target = createHash('sha256')
            .update(JSON.stringify([origin, agent.companyId, agent.id, task, reviewerUserId, intent]))
            .digest('hex');
          const key = 'handoff_' + createHash('sha256').update(id).digest('hex');
          const handoff = await job.operation(key).perform(target, () => board(reviewerUserId));
          if (handoff.state !== 'applied') return failed('handoff_pending');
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
