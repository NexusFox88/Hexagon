// A snapshot is a read-only observation. Only the host can fence its processes.
import { createHash } from 'node:crypto';

export function seats(snapshot) {
  if (!snapshot?.ok || !Array.isArray(snapshot.result?.terminals)) throw new Error('invalid_snapshot');
  return snapshot.result.terminals.map((t) => {
    const fields = [t.executionHostId, t.worktreeId, t.handle];
    const identified = fields.every((s) => typeof s === 'string' && s.length > 0);
    const key = identified ? createHash('sha256').update(JSON.stringify(fields)).digest('hex') : null;
    const generation =
      typeof t.incarnationId === 'string' &&
      /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(t.incarnationId)
        ? t.incarnationId
        : null;
    const live =
      key &&
      generation &&
      t.connected === true &&
      t.writable === true &&
      t.orphaned === false &&
      t.verdict === 'live';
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
  // Work backwards from the observed head so a busy observer usually reads one page.
  let end = BigInt(head.last_id);
  let last = 0;
  while (end > 0n) {
    const start = end > 500n ? end - 500n : 0n;
    const { events } = await client.externalEvents(job.id, String(start));
    if (events.length < Number(end - start)) throw new Error('snapshot_gap');
    const previous = events
      .slice(0, Number(end - start))
      .reverse()
      .find((e) => e.type === 'host.snapshot');
    if (previous) {
      last = previous.data.sequence;
      if (!Number.isSafeInteger(last) || last < 1) throw new Error('invalid_sequence');
      break;
    }
    end = start;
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
