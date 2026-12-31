import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { openWorkflow } from "./workflow.mjs";

const [scenario, stage] = process.argv.slice(2);
if (!stage) {
  for (const [name, stages] of Object.entries({
    complete: ["start", "approve", "check", "finish"],
    cancel: ["start", "approve", "cancel"],
    stale: ["start", "approve", "stale"],
    changed: ["start", "approve", "changed"],
    decline: ["start", "decline"],
    lost: ["start", "approve", "restart", "finish"],
  })) {
    const cwd = mkdtempSync(join(tmpdir(), "review-"));
    try {
      for (const action of stages) {
        // The killed dispatch worker cannot release its 15-second ownership lease.
        if (action === "restart") await wait(17000);
        const proc = spawnSync(
          process.execPath,
          [fileURLToPath(import.meta.url), name, action],
          {
            cwd,
            timeout: 60000,
            encoding: "utf8",
            env: { ...process.env, MASTRA_AGENT_THREAD_LEASE_TTL_MS: "15000" },
          },
        );
        if (proc.error) throw proc.error;
        if (action === "approve")
          assert.equal(proc.signal, "SIGKILL", proc.stderr);
        else assert.equal(proc.status, 0, proc.stderr);
        assert.equal(
          existsSync(join(cwd, "accepted")),
          action !== "start" && name !== "decline",
        );
        assert.equal(existsSync(join(cwd, "cancelled")), action === "cancel");
        assert.equal(
          existsSync(join(cwd, "replayed")),
          name === "lost" && ["restart", "finish"].includes(action),
        );
      }
      console.log(name, "passed");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  }
} else {
  const job = {
    session: "workspace",
    workflowId: "review-1",
    request: "order-39",
    instruction:
      stage === "changed" ? "Use a new patch" : "Fix duplicate refunds",
  };
  const client = {
    async submit(session, instruction, key) {
      const request = JSON.stringify([session, instruction, key]);
      if (stage === "restart") {
        assert.equal(readFileSync("accepted", "utf8"), request);
        writeFileSync("replayed", key, { flag: "wx" });
      } else {
        writeFileSync("accepted", request, { flag: "wx" });
        if (scenario === "lost") process.kill(process.pid, "SIGKILL");
      }
      return { id: "issued", session_id: session };
    },
    async run(id) {
      assert.equal(id, "issued");
      const state = existsSync("cancelled")
        ? "cancelled"
        : stage === "finish"
          ? "completed"
          : "running";
      return { id, state, session_id: "workspace" };
    },
    async cancel(id) {
      assert.equal(id, "issued");
      writeFileSync("cancelled", id, { flag: "wx" });
    },
  };
  const { run, ref } = await openWorkflow(
    client,
    "file:" + resolve("workflow.db"),
    job,
  );
  if (stage === "start") {
    const result = await run.start({ inputData: { ref } });
    assert.equal(result.suspendPayload.dispatch.ref, ref);
  } else if (stage === "restart") {
    const result = await run.restart();
    assert.equal(result.suspendPayload.observe.id, "issued");
    assert.equal(result.suspendPayload.observe.ref, ref);
  } else if (stage === "approve" || stage === "decline") {
    const result = await run.resume({
      step: "dispatch",
      resumeData: { ref, approve: stage === "approve" },
    });
    if (stage === "approve") {
      assert.notEqual(scenario, "lost");
      assert.equal(result.suspendPayload.observe.id, "issued");
      process.kill(process.pid, "SIGKILL");
    }
    assert.equal(result.status, "failed");
    assert.match(result.error.message, /Dispatch declined/);
  } else {
    const id = stage === "stale" ? "stale" : "issued";
    const action = ["check", "finish"].includes(stage) ? "check" : "cancel";
    const result = await run.resume({
      step: "observe",
      resumeData: { ref, id, action },
    });
    if (stage === "check")
      assert.equal(result.suspendPayload.observe.state, "running");
    else if (stage === "cancel" || stage === "finish") {
      assert.deepEqual(result.result, {
        ref,
        id,
        state: stage === "cancel" ? "cancelled" : "completed",
      });
    } else {
      assert.equal(result.status, "failed");
      assert.match(
        result.error.message,
        stage === "stale" ? /Stale resume request/ : /Job changed/,
      );
    }
  }
  process.exit(0);
}
