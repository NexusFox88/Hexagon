import { it, expect, vi, afterEach } from "vitest";
import {
  mkdtemp,
  rm,
  stat,
  readFile,
  writeFile,
  mkdir,
  symlink,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import Fastify from "fastify";
import { LocalUsage, blocked } from "../modules/telemetry/local.js";
import {
  usageHooks,
  observeRun,
  observeValidation,
} from "../modules/telemetry/routes.js";

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true })),
  );
});
async function setup(status = 202) {
  const root = await mkdtemp(join(tmpdir(), "hx-usage-"));
  roots.push(root);
  const dir = join(root, "telemetry");
  const env: NodeJS.ProcessEnv = {};
  const send = vi.fn(
    async (_url: unknown, _init?: RequestInit) =>
      new Response(null, { status }),
  );
  const usage = new LocalUsage(dir, env, send);
  return { usage, env, dir, file: join(dir, "usage-v1"), send };
}
it("defaults on only in a new directory, keeps status and preview offline, rotates privately and honors disable", async () => {
  const { usage, dir, file, send } = await setup();
  expect(await usage.command()).toMatchObject({
    enabled: true,
    preference: "default-on",
  });
  expect(await usage.command("preview")).toMatchObject({
    example: { id: "0".repeat(32) },
  });
  await expect(stat(dir)).rejects.toMatchObject({ code: "ENOENT" });
  const notice = vi.fn();
  expect(await usage.prepare(notice)).toBe(false);
  expect(await usage.prepare(notice)).toBe(true);
  expect(notice).toHaveBeenCalledTimes(1);
  const id = await readFile(file, "utf8");
  expect(id).toMatch(/^[a-f0-9]{32}$/);
  if (process.platform !== "win32")
    expect((await stat(file)).mode & 0o777).toBe(0o600);
  expect(JSON.stringify(await usage.command("preview"))).not.toContain(id);
  await usage.command("reset");
  expect(await readFile(file, "utf8")).not.toBe(id);
  await usage.command("disable");
  expect(await usage.command("reset")).toMatchObject({ preference: "off" });
  expect(await usage.prepare(notice)).toBe(false);
  expect(await readFile(file, "utf8")).toBe("off");
  expect(send).not.toHaveBeenCalled();
});
it("preserves a missing or damaged setting and ignores a symlink", async () => {
  const { usage, dir, file } = await setup();
  await mkdir(dir, { mode: 0o700 });
  expect(await usage.prepare()).toBe(false);
  await writeFile(file, "not a setting", { mode: 0o600 });
  expect(await usage.prepare()).toBe(false);
  expect(await usage.command()).toMatchObject({ enabled: false });
  await rm(file);
  const other = join(dir, "other");
  await writeFile(other, "a".repeat(32), { mode: 0o600 });
  await symlink(other, file);
  expect(await usage.prepare()).toBe(false);
  await usage.command("disable");
  expect(await readFile(other, "utf8")).toBe("a".repeat(32));
});
it("blocks unattended and opt-out environments before writing preferences", async () => {
  for (const key of [
    "DO_NOT_TRACK",
    "DNT",
    "SEC_GPC",
    "CI",
    "GITHUB_ACTIONS",
    "JENKINS_URL",
    "GITLAB_CI",
    "BUILDKITE",
    "TF_BUILD",
    "VITEST",
  ])
    expect(blocked({ [key]: "true" })).toBe(true);
  const { usage, env, dir } = await setup();
  env.HEXAGON_TELEMETRY = "0";
  expect(await usage.prepare()).toBe(false);
  await expect(stat(dir)).rejects.toMatchObject({ code: "ENOENT" });
  await usage.command("disable");
  env.HEXAGON_TELEMETRY = "1";
  expect(await usage.prepare()).toBe(false);
});
it("sends only fixed fields and retries a 5xx once with the same UUID", async () => {
  const { usage, send } = await setup(503);
  await usage.command("enable");
  usage.record("python", "session_create", "ok");
  usage.record("python", "my-project", "ok");
  usage.record("python", "session_create", "unknown error");
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2), {
    timeout: 3000,
  });
  const a = send.mock.calls[0]![1]!,
    b = send.mock.calls[1]![1]!;
  expect(a.headers).toEqual(b.headers);
  expect(a.body).toBe(b.body);
  expect(Object.keys(JSON.parse(String(a.body))).sort()).toEqual([
    "arch",
    "id",
    "operation",
    "os",
    "result",
    "surface",
    "version",
  ]);
  expect(a.redirect).toBe("manual");
});
it("does not retry after opt-out or on rate limiting", async () => {
  const { usage, send } = await setup(503);
  await usage.command("enable");
  usage.record("api", "session_create", "ok");
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  await usage.command("disable");
  await delay(330);
  expect(send).toHaveBeenCalledTimes(1);
  send.mockResolvedValue(new Response(null, { status: 429 }));
  await usage.command("enable");
  usage.record("api", "run_submit", "error");
  await delay(390);
  expect(send).toHaveBeenCalledTimes(2);
});
it("bounds concurrency even if a relay is unavailable", async () => {
  const { usage, send } = await setup();
  send.mockImplementation(() => new Promise(() => {}));
  await usage.command("enable");
  for (let i = 0; i < 100; i++) usage.record("api", "external_start", "ok");
  await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(4));
});
it("counts approved routes after authentication, drops private values and suppresses polls", async () => {
  const app = Fastify();
  const record = vi.fn();
  app.decorateRequest("tenant", "");
  app.addHook("onRequest", async (req) => {
    if (req.headers.authorization) req.tenant = "PRIVATE";
  });
  usageHooks(app, { record });
  app.post("/v1/sessions", async (_req, reply) =>
    reply.code(400).send({ error: "PRIVATE" }),
  );
  app.get("/v1/runs/:id", async (req) => {
    observeRun(req, "completed");
    return { output: "PRIVATE" };
  });
  app.post("/v1/connections/:id/validate", async (req) => {
    observeValidation(req, "invalid");
    return { status: "invalid", error: "PRIVATE" };
  });
  app.get("/v1/secrets", async () => []);
  try {
    const headers = {
      authorization: "PRIVATE",
      "x-hexagon-client": "typescript",
    };
    const op = {
      method: "POST" as const,
      url: "/v1/sessions?key=PRIVATE",
      payload: { prompt: "PRIVATE" },
    };
    await app.inject(op);
    for (const key of ["dnt", "sec-gpc"])
      await app.inject({ ...op, headers: { ...headers, [key]: "1" } });
    await app.inject({ ...op, headers });
    await app.inject({ url: "/v1/secrets", headers });
    await app.inject({
      method: "POST",
      url: "/v1/connections/PRIVATE/validate",
      headers: { ...headers, "x-hexagon-client": "quickstart" },
    });
    for (let i = 0; i < 3; i++)
      await app.inject({
        url: "/v1/runs/PRIVATE",
        headers: { authorization: "PRIVATE", "sec-fetch-site": "same-origin" },
      });
    expect(record.mock.calls).toEqual([
      ["typescript", "session_create", "error"],
      ["quickstart", "connection_validate", "error"],
      ["console", "run_observed", "ok"],
    ]);
  } finally {
    await app.close();
  }
});
it("checks worker privacy, health counters, UUIDs, rate limits and upstream errors", () => {
  execFileSync(
    process.execPath,
    ["--test", "tooling/telemetry/worker.checks.mjs"],
    { timeout: 10000 },
  );
});
