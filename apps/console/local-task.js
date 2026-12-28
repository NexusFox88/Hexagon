// A review starts from a snapshot. Host paths never reach the guest.
// The example and its measured outputs come from one trusted function.
// Never run code from an upload or from a model to produce this table.
// prettier-ignore
function total(subtotal) {
  const fee = subtotal > 5000
    ? 0 : 499;
  return subtotal + fee;
}

export const sample = {
  name: 'shipping.js',
  source: `// Free shipping from $50.
// All amounts are in cents.
export ${total.toString()}
`,
};

export const sampleLine = sample.source.split('\n').findIndex((line) => line.includes('subtotal >')) + 1;
export const sampleCases = [
  [4999, 5498],
  [5000, 5000],
  [5001, 5001],
].map(([subtotal, expected]) => ({
  subtotal,
  expected,
  actual: total(subtotal),
}));

// Enumerate the fixed example's possible comparisons. No dynamic evaluation.
const comparisons = {
  '>': (a, b) => a > b,
  '<': (a, b) => a < b,
  '>=': (a, b) => a >= b,
  '<=': (a, b) => a <= b,
  '===': (a, b) => a === b,
  '!==': (a, b) => a !== b,
};
export const comparisonChecks = Object.entries(comparisons).map(([operator, compare]) => {
  const failures = sampleCases.filter(
    ({ subtotal, expected }) => subtotal + (compare(subtotal, 5000) ? 0 : 499) !== expected,
  );
  return { condition: `subtotal ${operator} 5000`, failedSubtotals: failures.map((test) => test.subtotal) };
});
export const passingComparison = comparisonChecks.find((c) => !c.failedSubtotals.length)?.condition;

const maxBytes = 128 * 1024;
const supported =
  /^[A-Za-z0-9][A-Za-z0-9._-]{0,98}\.(?:py|rs|go|java|c|h|cc|cpp|cs|rb|js|mjs|tsx?|jsx|md|txt|css|html|sql|vue|kt|swift)$/i;
const sensitive =
  /(?:^|[._-])(?:auth|passwords?|credentials?|secrets?|tokens?|id_rsa|config|env|private|keystore)(?:[._-]|$)/i;
const suspicious =
  /-----BEGIN [^-]*PRIVATE KEY-----|\b(?:ghp_|github_pat_|sk-[a-z0-9]|AKIA)[\w-]{10,}|(?:api[_-]?key|password|secret|access[_-]?token|authorization)\s*["']?\s*[:=]\s*["']?\S{4}/i;

export async function readSnapshot(files) {
  if (!files.length || files.length > 8) throw Error('file_count');
  const names = new Set();
  let size = 0;
  const snapshot = [];
  for (const file of files) {
    const key = file.name.toLowerCase();
    if (!supported.test(file.name) || sensitive.test(file.name) || names.has(key) || file.webkitRelativePath)
      throw Error('file_name');
    names.add(key);
    size += file.size;
    if (!file.size || size > maxBytes) throw Error('file_size');
    let source;
    try {
      source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await file.arrayBuffer());
    } catch {
      throw Error('file_text');
    }
    if (!source.trim() || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(source)) throw Error('file_text');
    if (suspicious.test(source)) throw Error('file_secret');
    snapshot.push({ name: file.name, source });
  }
  return snapshot;
}

export function uploadFiles(snapshot) {
  return snapshot.map(({ name, source }) => {
    const bytes = new TextEncoder().encode(source);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return { path: name, content_base64: btoa(binary) };
  });
}

export const roles = { review: 'review.md', tests: 'tests.md' };

export function definitionFor(sandbox, model, name) {
  return {
    name,
    sandbox_connection_id: sandbox,
    model_connection_id: model,
    harness: { id: 'pi', version: '1.5.2' },
    credential_mode: 'sandbox',
  };
}

// The browser keeps IDs and phases only. A lost create acknowledgement cannot be
// retried safely. A lost Run response can be reconciled inside the new Session.
export async function submitTask({ api, definition, files, prompt, job, save }) {
  if (job.phase !== 'planned' || job.session || job.run) throw Error('already_started');
  job.phase = 'creating';
  save();
  const session = await api('POST', '/sessions', definition);
  job.session = session.id;
  job.phase = 'uploading';
  save();
  await api('POST', '/sessions/' + job.session + '/files', { files });
  job.phase = 'submitting';
  save();
  const run = await api(
    'POST',
    '/sessions/' + job.session + '/runs',
    { input: prompt, origin: { request_id: job.key } },
    { 'Idempotency-Key': job.key },
  );
  job.run = run.id;
  job.phase = 'observing';
  save();
}

export async function readReport(api, job) {
  const { artifacts } = await api('GET', '/runs/' + job.run + '/artifacts');
  const report = artifacts.find(
    (a) => a.name === roles[job.role] && a.run_id === job.run && a.session_id === job.session,
  );
  if (!report || report.size < 1 || report.size > 1024 * 1024) throw Error('missing_report');
  const bytes = await api('GET', '/artifacts/' + encodeURIComponent(report.id) + '/content');
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  if (report.size !== bytes.byteLength || report.sha256 !== hash) throw Error('report_changed');
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  if (!text.trim()) throw Error('missing_report');
  return { text, report, bytes };
}

// Read the retained result in the same local workspace, with no new inference.
export function reportCode(language, dir, job, report) {
  const q = JSON.stringify;
  if (language === 'python')
    return `from hashlib import sha256
from pathlib import Path
from hexagon import Hexagon

client = Hexagon.local(data_directory=${q(dir)})
run = client.run(${q(job.run)})
if run["session_id"] != ${q(job.session)} or run["state"] != "completed":
    raise RuntimeError("unexpected_run")
data = client.download_artifact(${q(report.id)})
if sha256(data).hexdigest() != ${q(report.sha256)}:
    raise RuntimeError("integrity_check_failed")
with Path(${q(report.name)}).open("xb") as output:
    output.write(data)
print(run["output"]["text"])`;
  return `import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { Hexagon } from "@hexagon/agent-sdk";

const client = await Hexagon.local({ dataDirectory: ${q(dir)} });
const run = await client.run(${q(job.run)});
if (run.session_id !== ${q(job.session)} || run.state !== "completed")
  throw new Error("unexpected_run");
const bytes = await client.downloadArtifact(${q(report.id)});
if (createHash("sha256").update(Buffer.from(bytes)).digest("hex") !== ${q(report.sha256)})
  throw new Error("integrity_check_failed");
await writeFile(${q(report.name)}, new Uint8Array(bytes), { flag: "wx", mode: 0o600 });
console.log(run.output?.text);`;
}
