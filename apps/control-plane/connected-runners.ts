import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { ConnectedRunners } from '../../modules/execution/connected-runners.js';

// Device tokens use their own namespace. They never authenticate as application or owner keys.
export function deviceRoutes(app: FastifyInstance, pool: pg.Pool) {
  const service = new ConnectedRunners(pool);
  app.post('/v1/runner/pair', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    return service.pair(req.headers.authorization, req.body);
  });
  app.post('/v1/runner/contact', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    return service.contact(req.headers.authorization, req.body);
  });
}

export function runnerRoutes(api: FastifyInstance, pool: pg.Pool) {
  const service = new ConnectedRunners(pool);
  api.post('/runners/invitations', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    return service.invite(req.tenant, req.body);
  });
  api.post('/runners/start', async (req) => service.start(req.tenant, req.body));
  api.get('/runners/activity', async (req) => service.activity(req.tenant, req.query));
  api.get('/runners', async (req) => service.list(req.tenant));
  api.post<{ Params: { id: string } }>('/runners/:id/revoke', async (req) =>
    service.revoke(req.tenant, req.params.id),
  );
  api.post<{ Params: { id: string } }>('/external-runs/:id/actions', async (req) =>
    service.dispatch(req.tenant, req.params.id, req.body),
  );
  api.get<{ Params: { id: string } }>('/external-runs/:id/actions', async (req, reply) => {
    reply.header('cache-control', 'no-store');
    return service.history(
      req.tenant,
      req.params.id,
      (req as typeof req & { executionPrincipal: { role: string } }).executionPrincipal.role === 'owner',
    );
  });
  api.post('/external-runs/:run_id/actions/:action_id/delivery', async (req) =>
    service.deliver(
      req.tenant,
      req.params,
      req.body,
      (req as typeof req & { executionPrincipal: { key_id: string } }).executionPrincipal.key_id,
    ),
  );
  api.post('/external-runs/:run_id/actions/:action_id/decision', async (req) =>
    service.decide(
      req.tenant,
      req.params,
      req.body,
      (req as typeof req & { executionPrincipal: { key_id: string } }).executionPrincipal.key_id,
    ),
  );
}
