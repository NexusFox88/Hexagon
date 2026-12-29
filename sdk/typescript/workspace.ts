import { readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import type { RunnerAction } from './index.js';

export interface ReviewOptions {
  state: string;
  repo: string;
  checks: string[];
  remote?: string;
  repair?: string[];
  timeout?: number;
  python?: string;
}
export type Change = ReviewOptions &
  ({ files: Record<string, string>; patch?: never } | { patch: string; files?: never });
export interface DraftOptions {
  state: string;
  repository: string;
  base: string;
  revision: string;
  title: string;
  body?: string;
  python?: string;
}
export interface DraftReceipt {
  number: number;
  url: string;
  state: string;
  draft: boolean;
  commit: string;
}

function device<T>(operation: string, args: object, python = 'python3'): Promise<T> {
  // The installed runner owns a single ledger shared across language boundaries.
  // Pass secrets only through stdin. Never forward a child traceback to the caller.
  return new Promise((resolve, reject) => {
    const input = JSON.stringify({ ...args, operation });
    const child = spawn(python, ['-m', 'hexagon.workspace'], {
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
    });
    let result = '';
    child.stdout.setEncoding('utf8').on('data', (chunk) => (result += chunk));
    child.on('error', reject);
    child.stdin.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0)
        return reject(
          new Error('Local runner ' + operation + ' failed. Inspect the device ledger before retrying.'),
        );
      try {
        resolve(JSON.parse(result) as T);
      } catch {
        reject(new Error('Invalid local runner reply'));
      }
    });
    child.stdin.end(input);
  });
}
export function tickRunner(state: string, python?: string) {
  return device<string>('tick', { state }, python);
}
export function provision(server: string, workspace: string, code: string, options: Change) {
  const { python, repo, state, checks, remote, repair, timeout, files, patch } = options;
  return device<string>(
    'provision',
    { repo, state, checks, remote, repair, timeout, files, patch, server, workspace, code },
    python,
  );
}
export function draft(server: string, run: string, action: RunnerAction, options: DraftOptions) {
  const { python, state, repository, base, title, body, revision } = options;
  return device<DraftReceipt>(
    'draft',
    { state, repository, base, title, body, revision, server, run, action },
    python,
  );
}

export interface RepairFeedback {
  base: string;
  diff: string;
  output: string;
  attempt: number;
  tests: { total: number; failed: number; skipped: number };
}
/** Run inside the trusted repair executable, never the UI. */
export async function repairWith(handler: (input: RepairFeedback) => string | Promise<string>) {
  const [source, target] = process.argv.slice(-2);
  if (!source || !target) throw new Error('missing_feedback');
  const request = JSON.parse(await readFile(source, 'utf8')) as RepairFeedback;
  const patch = await handler(request);
  if (!patch || patch === request.diff || Buffer.byteLength(patch) > 32768)
    throw new Error('replacement_required');
  await writeFile(target, patch, { flag: 'wx', mode: 0o600 });
}
