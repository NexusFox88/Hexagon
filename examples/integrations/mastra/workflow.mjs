import { createHash } from "node:crypto";
import { Mastra } from "@mastra/core/mastra";
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { LibSQLStore } from "@mastra/libsql";
import { z } from "zod";

const reference = z.object({ ref: z.string() });
const receipt = reference.extend({ id: z.string() });
const outcome = receipt.extend({ state: z.string() });
const terminal = new Set(["completed", "failed", "cancelled"]);

// Load job from the authenticated application's durable store on every start or resume.
export async function openWorkflow(client, database, job) {
  const { session, request, instruction, workflowId } = job;
  for (const field of [session, request, instruction, workflowId]) {
    if (typeof field !== "string" || !field.trim())
      throw new Error("Missing job field");
  }
  const ref = createHash("sha256")
    .update(JSON.stringify([session, request, instruction, workflowId]))
    .digest("hex");
  const check = (value) => {
    if (value !== ref) throw new Error("Job changed after dispatch");
  };
  const dispatch = createStep({
    id: "dispatch",
    inputSchema: reference,
    outputSchema: receipt,
    suspendSchema: reference,
    resumeSchema: reference.extend({ approve: z.boolean() }),
    execute: async ({ inputData, suspend, resumeData }) => {
      check(inputData.ref);
      if (!resumeData) return suspend({ ref });
      check(resumeData.ref);
      if (resumeData.approve !== true) throw new Error("Dispatch declined");
      const accepted = await client.submit(session, instruction, request);
      if (!accepted.id || accepted.session_id !== session)
        throw new Error("Wrong session");
      return { ref, id: accepted.id };
    },
  });
  const observe = createStep({
    id: "observe",
    inputSchema: receipt,
    outputSchema: outcome,
    suspendSchema: outcome,
    resumeSchema: receipt.extend({ action: z.enum(["check", "cancel"]) }),
    execute: async ({ inputData, suspend, resumeData }) => {
      check(inputData.ref);
      const { id } = inputData;
      if (resumeData && (resumeData.ref !== ref || resumeData.id !== id)) {
        throw new Error("Stale resume request");
      }
      const status = async () => {
        const row = await client.run(id);
        if (row.session_id !== session || row.id !== id)
          throw new Error("Wrong Run");
        return row.state;
      };
      let state = await status();
      if (!terminal.has(state) && resumeData?.action === "cancel") {
        await client.cancel(id);
        state = await status();
      }
      const result = { ref, id, state };
      return terminal.has(state) ? result : suspend(result);
    },
  });
  const workflow = createWorkflow({
    id: "review",
    inputSchema: reference,
    outputSchema: outcome,
  })
    .then(dispatch)
    .then(observe)
    .commit();
  const app = new Mastra({
    workflows: { review: workflow },
    storage: new LibSQLStore({ id: "review", url: database }),
    logger: false,
  });
  const run = await app.getWorkflow("review").createRun({ runId: workflowId });
  return { run, ref };
}
