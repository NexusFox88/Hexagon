import { Operations } from '../../modules/execution/external-operations.js';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { ExternalRuns } from '../../modules/execution/external-runs.js';
import { runStream } from './run-stream.js';

const id = (req: FastifyRequest) => z.object({ id: z.string().uuid() }).parse(req.params).id;

export function externalRunRoutes(api: FastifyInstance, pool: pg.Pool) {
  const runs = new ExternalRuns(pool);
  const operations = new Operations(pool);
  api.get('/external-runs/:id/operations', async (req,reply) => {
    reply.header('cache-control','no-store');
    return operations.list(req.tenant,id(req),req.query);
  });
  api.post('/external-runs/:id/deliveries', async req => operations.receive(req.tenant,id(req),req.body));
  api.post('/external-runs/:id/operations', async req => operations.mutate(req.tenant,id(req),req.body));
  api.post('/external-runs/:id/operations/decision', async req =>
    operations.mutate(req.tenant,id(req),req.body,true));
  api.post('/external-runs', async (req, reply) => {
    const result = await runs.create(req.tenant, req.body);
    return reply.code(result.created ? 201 : 200).send(result.run);
  });
  api.get('/external-runs', async (req) => runs.list(req.tenant, req.query));
  api.get('/external-runs/:id', async (req) => runs.get(req.tenant, id(req)));
  api.get('/external-runs/:id/events', async (req) => {
    const { after } = z.object({ after: z.string().optional() }).strict().parse(req.query);
    return { events: await runs.events(req.tenant, id(req), after) };
  });
  api.post('/external-runs/:id/events', async (req) => runs.append(req.tenant, id(req), req.body));
  api.get('/external-runs/:id/stream', async (req, reply) => runStream({
    get: (tenant, run) => runs.get(tenant, run),
    // Release the DB connection before yielding. Bound each slow socket's retained page.
    events: (tenant, run, after) => runs.events(tenant, run, after, 32),
  }, req, reply));
  api.post('/external-runs/:id/cancel', async (req) => runs.cancel(req.tenant, id(req)));
  api.post('/external-runs/:id/finish', async (req) => runs.finish(req.tenant, id(req), req.body));
}
