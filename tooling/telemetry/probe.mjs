// Synthetic only. Never load application data, credentials or real installation IDs.
import { randomUUID } from "node:crypto";
const dry = process.argv.length === 2;
if (!dry && (process.argv.length !== 3 || process.argv[2] !== "--live"))
  throw Error("Use --live or omit arguments to preview.");
const endpoint = "https://hexagon-telemetry.gobare-website.workers.dev/v1";
const body = {
  id: "0".repeat(31) + "1",
  surface: "api",
  operation: "session_create",
  result: "ok",
  version: "dev",
  os: "other",
  arch: "other",
};
const uuid = randomUUID();
if (dry) {
  console.log(JSON.stringify({ endpoint, uuid, body }, null, 2));
} else {
  for (const key of [
    "DO_NOT_TRACK",
    "DNT",
    "SEC_GPC",
    "CI",
    "GITHUB_ACTIONS",
    "GITLAB_CI",
    "BUILDKITE",
    "TF_BUILD",
    "JENKINS_URL",
    "VITEST",
  ]) {
    if (
      process.env[key] &&
      !/^(0|off|false|no)$/i.test(process.env[key].trim())
    )
      throw Error("Probe suppressed");
  }
  if (
    process.env.NODE_ENV === "test" ||
    /^(0|off|false|no)$/i.test(process.env.HEXAGON_TELEMETRY?.trim() ?? "")
  )
    throw Error("Probe suppressed");
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(5500),
    headers: { "Content-Type": "application/json", "X-Hexagon-Event": uuid },
    body: JSON.stringify(body),
  });
  console.log(JSON.stringify({ uuid, status: response.status }));
  if (response.status !== 202) process.exitCode = 1;
}
