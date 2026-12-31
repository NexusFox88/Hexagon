// A snapshot is a read-only observation. Only the host can fence its processes.
import { createHash } from 'node:crypto';

export function seats(snapshot) {
  if (!snapshot?.ok || !Array.isArray(snapshot.result?.terminals)) throw new Error('invalid_snapshot');
  return snapshot.result.terminals.map((t) => {
    const fields = [t.executionHostId, t.worktreeId, t.handle];
    const identified = fields.every((s) => typeof s === 'string' && s.length > 0);
    const key = identified ? createHash('sha256').update(JSON.stringify(fields)).digest('hex') : null;
    const generation =
      typeof t.incarnationId === 'string' && /^[a-f0-9-]{36}$/i.test(t.incarnationId)
        ? t.incarnationId
        : null;
    const live = key && generation && t.connected && t.writable && !t.orphaned && t.verdict === 'live';
    return { key, generation, state: live ? 'observed_live' : 'unknown' };
  });
}

// The trusted collector assigns a durable, strictly increasing sequence BEFORE polling Orca.
export async function observe(client, job, snapshot, sequence) {
  if (!Number.isSafeInteger(sequence) || sequence < 1) throw new Error('invalid_sequence');
  const current = seats(snapshot);
  if (current.length > 256) throw new Error('snapshot_too_large');
  const seen = new Set();
  for (const seat of current) {
    if (seat.key && seen.has(seat.key)) throw new Error('ambiguous_owner');
    seen.add(seat.key);
  }
  const head = await client.externalRun(job.id);
  let after = '0';
  let last = 0;
  while (BigInt(after) < BigInt(head.last_id)) {
    const { events } = await client.externalEvents(job.id, after);
    if (!events.length) throw new Error('snapshot_gap');
    for (const e of events) {
      if (e.type === 'host.snapshot') last = Math.max(last, e.data.sequence);
      after = e.id;
    }
  }
  if (sequence <= last) return { updated: false, last };
  await client.appendExternalEvent(job.id, {
    source_id: 'host/' + sequence,
    expected_after: head.last_id,
    type: 'host.snapshot',
    data: { sequence, seats: current },
  });
  return { updated: true, last: sequence };
}
