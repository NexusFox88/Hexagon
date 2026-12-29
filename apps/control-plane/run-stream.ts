import { Readable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { ExecutionError } from '../../modules/execution/errors.js';

type Source = {
  get(tenant: string, id: string): Promise<{ state: string; last_id?: string }>;
  events(
    tenant: string,
    id: string,
    after: string,
  ): Promise<Array<{ id: string; type: string; data: unknown }>>;
};

export async function runStream(source: Source, request: FastifyRequest, reply: FastifyReply) {
  const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
  const position = z
    .string()
    .regex(/^\d{1,19}$/)
    .refine((v) => v.length < 19 || v <= '9223372036854775807');
  const query = z.object({ after: position.optional() }).parse(request.query);
  let cursor = BigInt(position.parse(query.after ?? request.headers['last-event-id'] ?? '0')).toString();
  const tenant = request.tenant;
  const initial = await source.get(tenant, id);
  if (initial.last_id !== undefined && BigInt(cursor) > BigInt(initial.last_id))
    throw new ExecutionError('cursor_ahead', 409);
  const abort = new AbortController();
  reply.raw.once('close', () => abort.abort());
  const stream = Readable.from(
    (async function* () {
      try {
        let heartbeat = Date.now();
        while (!abort.signal.aborted) {
          const rows = await source.events(tenant, id, cursor);
          for (const row of rows) {
            if (abort.signal.aborted) return;
            cursor = row.id;
            yield `id: ${row.id}\nevent: ${row.type}\ndata: ${JSON.stringify(row.data)}\n\n`;
          }
          if (rows.length) continue;
          const run = await source.get(tenant, id);
          if (['completed', 'failed', 'cancelled'].includes(run.state)) {
            // A final transaction can commit between the empty page and the state read.
            if ((await source.events(tenant, id, cursor)).length) continue;
            yield `event: stream.end\ndata: ${JSON.stringify({ state: run.state })}\n\n`;
            return;
          }
          if (Date.now() - heartbeat >= 15000) {
            yield ': keepalive\n\n';
            heartbeat = Date.now();
          }
          await sleep(500, undefined, { signal: abort.signal });
        }
      } catch (error) {
        if (!abort.signal.aborted) throw error;
      }
    })(),
  );
  return reply
    .header('content-type', 'text/event-stream')
    .header('cache-control', 'no-cache')
    .header('x-accel-buffering', 'no')
    .send(stream);
}
