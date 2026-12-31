// Test backend. Put the file in an isolated, operator-owned directory.
import { Hexagon } from 'hexagon-agent-sdk';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';

const file = (name) => new URL(name, import.meta.url);
export default async function binding(scope) {
  const { base, token } = JSON.parse(readFileSync(file('client.json')));
  const { task, company, agent, round, failCleanup, review, reviewerUserId } = JSON.parse(
    readFileSync(file('task.json')),
  );
  if (scope && (company !== scope.company || agent !== scope.agent || task !== scope.task))
    throw new Error('Wrong assignment');
  const client = new Hexagon(base, token);
  const job = await client.track(scope ? 'paperclip' : 'paseo', task);
  return {
    job,
    id: round,
    review,
    reviewerUserId,
    intent: 'check_v1',
    cleanup: failCleanup
      ? async () => {
          unlinkSync(file('temporary-resource'));
          writeFileSync(
            file('cleanup-proof.json'),
            JSON.stringify({ outcome: 'applied', receipt_id: randomUUID(), stop_id: randomUUID() }),
          );
          throw new Error('Acknowledgement lost');
        }
      : undefined,
    async execute(grant, signal) {
      if (failCleanup) writeFileSync(file('temporary-resource'), 'leased');
      signal?.throwIfAborted();
      const db = new DatabaseSync(file('destination.db'));
      const receipt_id = randomUUID();
      try {
        db.exec('CREATE TABLE IF NOT EXISTS checks(task,round,generation,receipt)');
        db.prepare('INSERT INTO checks VALUES (?,?,?,?)').run(task, round, grant.generation, receipt_id);
      } finally {
        db.close();
      }
      await delay(scope ? 30 : 2500);
      return { outcome: 'applied', receipt_id, stop_id: randomUUID() };
    },
  };
}
