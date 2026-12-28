import { definitionFor, roles, sample } from './local-task.js';

// Never embed uploaded file contents, the original prompt, or a credential.
// Pin the connection revisions and all input digests to the observed review.
export async function repeatCode(dir, job, session, files) {
  const links = session.definition.connections;
  const sandbox = links.find((c) => c.kind === 'sandbox' && c.provider === 'boxlite');
  const model = links.find((c) => c.kind === 'model');
  if (
    !sandbox ||
    !model ||
    job.session !== session.id ||
    !files.length ||
    files.length > 8 ||
    files.some((f) => !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(f.path) || !/^[a-f0-9]{64}$/.test(f.sha256))
  )
    throw Error('invalid_snapshot');
  const q = JSON.stringify;
  const demo = await sampleMatches(files);
  const inputs = q(files.map((f) => [f.path, f.sha256]));
  const versions = q([sandbox, model].map((c) => [c.id, c.version]));
  const definition = q(definitionFor(sandbox.id, model.id, 'Local ' + job.role));
  const name = q(roles[job.role]),
    output = q('new-' + roles[job.role]);
  const journal = q('hexagon-' + job.run + '.json');
  const python = `import json, sys, time, uuid
from hashlib import sha256
from pathlib import Path
from hexagon import Hexagon

client = Hexagon.local(data_directory=${q(dir)})
journal = Path(${journal})
mode = sys.argv[1:]
if mode == ["--start"]:
    original = client.run(${q(job.run)})
    if original["session_id"] != ${q(job.session)}:
        raise RuntimeError("wrong_original_session")
    live = client.list_connections()["connections"]
    for ident, version in ${versions}:
        if not any(c["id"] == ident and c["version"] == version and c["enabled"] for c in live):
            raise RuntimeError("check_connection_revision")
    files = {}
    for name, digest in ${inputs}:
        data = ${demo ? q(sample.source) + '.encode()' : '(Path("inputs") / name).read_bytes()'}
        if sha256(data).hexdigest() != digest:
            raise RuntimeError("different_input")
        files[name] = data
    definition = ${definition}
    client.preflight_session(**definition)
    # Exclusive creation protects against a second launch and lost responses.
    with journal.open("x") as log:
        log.write("{}")
    session = client.create_session(**definition)
    state = {"session": session["id"], "key": str(uuid.uuid4())}
    journal.write_text(json.dumps(state))
    client.upload(state["session"], files)
    run = client.submit(state["session"], original["input"], state["key"])
    state["run"] = run["id"]
    journal.write_text(json.dumps(state))
elif mode in (["--resume"], ["--close"]):
    state = json.loads(journal.read_text())
else:
    raise SystemExit("Use --start, --resume or --close")
if "run" not in state:
    raise RuntimeError("check_sessions_before_retry")
for attempt in range(301):
    run = client.run(state["run"])
    if run["session_id"] != state["session"]:
        raise RuntimeError("session_mismatch")
    if run["state"] in ("completed", "failed", "cancelled"):
        break
    time.sleep(2)
else:
    raise TimeoutError("run_continues_use_resume")
if mode == ["--close"]:
    if client.close(state["session"])["state"] != "closed":
        raise RuntimeError("check_cleanup_in_console")
    print("closed")
    raise SystemExit
if run["state"] != "completed":
    raise RuntimeError("inspect_session_then_close")
items = client.artifacts(run["id"])["artifacts"]
item = next(a for a in items if a["name"] == ${name} and
            a["run_id"] == run["id"] and a["session_id"] == state["session"])
data = client.download_artifact(item["id"])
if not data.strip() or sha256(data).hexdigest() != item["sha256"]:
    raise RuntimeError("integrity_check_failed")
with Path(${output}).open("xb") as out:
    out.write(data)
print(run["output"]["text"])
# Run again with --close to release the VM.`;
  const typescript = `import { readFile, writeFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { Hexagon } from "@hexagon/agent-sdk";

const client = await Hexagon.local({ dataDirectory: ${q(dir)} });
const journal = ${journal};
const mode = process.argv.slice(2).join(" ");
const hash = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
let state: {session:string; key:string; run?:string};
if (mode === "--start") {
  const original = await client.run(${q(job.run)});
  if (!("input" in original) || typeof original.input !== "string") throw Error("missing_input");
  if (original.session_id !== ${q(job.session)}) throw Error("wrong_original_session");
  const live = (await client.listConnections()).connections;
  for (const [id, version] of ${versions} as const) {
    if (!live.some((c: any) => c.id === id && c.version === version && c.enabled))
      throw Error("check_connection_revision");
  }
  const files = [];
  for (const [path, digest] of ${inputs}) {
    const bytes = ${demo ? 'Buffer.from(' + q(sample.source) + ')' : 'await readFile("inputs/" + path)'};
    if (hash(bytes) !== digest) throw Error("different_input");
    files.push({ path, content_base64: bytes.toString("base64") });
  }
  const definition = ${definition} as const;
  await client.preflightSession(definition);
  await writeFile(journal, "{}", { flag: "wx", mode: 0o600 });
  const session = await client.createSession(definition);
  state = { session: session.id, key: randomUUID() };
  await writeFile(journal, JSON.stringify(state));
  await client.upload(state.session, files);
  const run = await client.submit(state.session, original.input, state.key);
  state.run = run.id;
  await writeFile(journal, JSON.stringify(state));
} else if (mode === "--resume" || mode === "--close") {
  state = JSON.parse(await readFile(journal, "utf8"));
} else throw Error("Use --start, --resume or --close");
if (!state.run) throw Error("check_sessions_before_retry");
const deadline = Date.now() + 600_000;
let run = await client.run(state.run);
while (!["completed", "failed", "cancelled"].includes(run.state)) {
  if (Date.now() > deadline) throw Error("run_continues_use_resume");
  await new Promise(resolve => setTimeout(resolve, 2000));
  run = await client.run(state.run);
}
if (run.session_id !== state.session) throw Error("session_mismatch");
if (mode === "--close") {
  if ((await client.close(state.session)).state !== "closed") throw Error("check_cleanup_in_console");
  console.log("closed");
} else {
  if (run.state !== "completed") throw Error("inspect_session_then_close");
  const items = (await client.artifacts(run.id)).artifacts;
  const item = items.find(a => a.name === ${name} && a.run_id === run.id &&
    a.session_id === state.session);
  if (!item) throw Error("missing_report");
  const bytes = Buffer.from(await client.downloadArtifact(item.id));
  if (!bytes.toString().trim() || hash(bytes) !== item.sha256)
    throw Error("integrity_check_failed");
  await writeFile(${output}, bytes, { flag: "wx", mode: 0o600 });
  console.log(run.output?.text);
}
// Run again with --close to release the VM.`;
  return { python, typescript, demo };
}

export async function sampleMatches(files) {
  const source = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sample.source));
  const digest = Array.from(new Uint8Array(source), (b) => b.toString(16).padStart(2, '0')).join('');
  return files.length === 1 && files[0].path === sample.name && files[0].sha256 === digest;
}
