import type { FastifyInstance, FastifyRequest } from "fastify";
import type { LocalUsage } from "./local.js";

// Only registered route templates reach this table. Never normalize raw URLs.
const operations = new Map([
  ["POST /v1/connections/:id/validate", "connection_validate"],
  ["POST /v1/sessions", "session_create"],
  ["POST /v1/sessions/:id/pause", "session_pause"],
  ["POST /v1/sessions/:id/resume", "session_resume"],
  ["POST /v1/sessions/:id/close", "session_close"],
  ["POST /v1/sessions/:id/runs", "run_submit"],
  ["POST /v1/runs/:id/cancel", "run_cancel"],
  ["POST /v1/approvals/:id/decision", "approval_decide"],
  ["GET /v1/artifacts/:id/content", "artifact_download"],
  ["POST /v1/external-runs", "external_start"],
  ["POST /v1/external-runs/:id/operations", "external_operation"],
  ["POST /v1/external-runs/:id/finish", "external_finish"],
]);
const failedValidation = new WeakSet<FastifyRequest>();
export function observeValidation(request: FastifyRequest, status: string) {
  if (status !== "ready") failedValidation.add(request);
}
const terminal = new WeakMap<FastifyRequest, string>();
export function observeRun(request: FastifyRequest, state: string) {
  if (state === "completed" || state === "failed" || state === "cancelled")
    terminal.set(request, state);
}
export function usageHooks(
  api: FastifyInstance,
  usage: Pick<LocalUsage, "record">,
) {
  const seen = new Set<string>();
  api.addHook("onResponse", async (req, reply) => {
    const headers = req.headers;
    if (
      !req.tenant ||
      reply.statusCode === 401 ||
      reply.statusCode === 403 ||
      headers.dnt === "1" ||
      headers["sec-gpc"] === "1"
    )
      return;
    const agent = headers["x-hexagon-client"];
    const surface =
      agent === "python" || agent === "typescript" || agent === "quickstart"
        ? agent
        : headers["sec-fetch-site"] === "same-origin"
          ? "console"
          : "api";
    const key = req.method + " " + req.routeOptions.url;
    const operation = operations.get(key);
    if (operation)
      usage.record(
        surface,
        operation,
        reply.statusCode < 300 && !failedValidation.has(req) ? "ok" : "error",
      );
    const state = terminal.get(req);
    if (state && key === "GET /v1/runs/:id" && reply.statusCode === 200) {
      // Bounded process-local poll suppression. No resource ID crosses the recorder boundary.
      const id = JSON.stringify([
        req.tenant,
        (req.params as { id: string }).id,
      ]);
      if (seen.has(id)) return;
      if (seen.size >= 1024) seen.delete(seen.values().next().value!);
      seen.add(id);
      usage.record(
        surface,
        "run_observed",
        state === "completed"
          ? "ok"
          : state === "failed"
            ? "error"
            : "cancelled",
      );
    }
  });
}
