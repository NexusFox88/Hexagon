// Copy this file to a private directory outside the project being checked.
import { Hexagon } from 'hexagon-agent-sdk';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { closeSync, fsyncSync, openSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

export default async function bind(scope, operatorModule = import.meta.url) {
  // Some plugin loaders copy JavaScript into a temporary tree. Keep the private files in place.
  const file = (name) => new URL(name, operatorModule);
  if (statSync(file('.')).mode & 0o077) throw new Error('Use a private directory');
  const { base, token } = JSON.parse(readFileSync(file('client.json')));
  const { company, agent, task, round, source, review } = JSON.parse(readFileSync(file('task.json')));
  if (scope && (scope.company !== company || scope.agent !== agent || scope.task !== task))
    throw new Error('Wrong assignment');
  if (
    !isAbsolute(source) ||
    !task ||
    !round ||
    !statSync(source).isFile() ||
    statSync(source).size > 1024 * 1024
  )
    throw new Error('Invalid assignment');
  const bytes = readFileSync(source);
  const job = await new Hexagon(base, token).track('syntax', digest(JSON.stringify([company, agent, task])));
  const id = digest(JSON.stringify(round));
  const intent = digest(bytes);
  return {
    job,
    id,
    intent,
    review,
    async execute(grant, signal, guard) {
      signal?.throwIfAborted();
      guard?.();
      // Check stdin as a module. No package scripts, imports or project configuration run.
      const child = spawnSync(process.execPath, ['--input-type=module', '--check'], {
        cwd: file('.'),
        env: {},
        input: bytes,
        stdio: ['pipe', 'ignore', 'ignore'],
        timeout: 10000,
      });
      if (child.error || child.signal || ![0, 1].includes(child.status)) throw new Error('Unconfirmed check');
      const proof = {
        stop_id: randomUUID(),
        receipt_id: randomUUID(),
        outcome: child.status === 0 ? 'applied' : 'not_applied',
      };
      const fd = openSync(file(grant.generation + '.json'), 'wx', 0o600);
      try {
        writeFileSync(fd, JSON.stringify({ grant, proof, exit: child.status }));
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      return proof;
    },
  };
}
