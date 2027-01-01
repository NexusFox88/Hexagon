# Execution contracts and application integration

Ordinary execution stays inside the Sandbox. The control plane submits and later
imports execution records; it is not a model or Tool forwarding dependency.

## Preflight and evidence

Successful preflight reports `readiness.scope: "configuration"` and
`readiness.cloud_execution: "not_checked"`. It validates the selected contract
without allocating a Sandbox or calling the model or Tools from one. A connection
verification instead reports `verification_scope: "control_plane"` and
`sandbox_execution: "not_checked"`: successful authentication from the control
plane does not prove network reachability or execution from a cloud Sandbox.
Console presents these scopes separately from matching real-cloud observations;
the original contract JSON remains available for inspection and copying.

`POST /v1/sessions/preflight`, Python `preflight_session` and TypeScript
`preflightSession` return the same `combination` object. `compatibility` describes
adapter declarations, not a successful real allocation. `execution` separately
reports capability ownership, explicit control-plane Tool dependencies, credential
isolation and task-boundary pause limitations. `credential_isolation` describes model
credential delivery; inspect each `tool_execution` entry independently. A provider-native
model key does not imply that Sandbox-local Tool credentials are hidden from guest code. `fingerprint` identifies the selected
contract inputs. `verification.observations` contains only matching scoped records;
`observed` is not an unrestricted certification. Each record lists SDKs, scenarios,
date and evidence. The fingerprint identifies adapter/model/connection/resource/network
configuration, not arbitrary prompt or schema correctness. Read the scenarios and evidence
for the tested schema and Tool. A changed execution contract must change its version and
be retested.

## Optional structured output

A direct Session or reusable Agent definition accepts `output_schema`. This is a
bounded JSON Schema Draft-07 object: 16 KiB, depth 20, at most 2,000 visited values. References,
regex patterns and format validators are not supported. Invalid schemas fail before
provisioning. The shared initialization compiler sends the schema as final-answer
guidance to an initialization-capable Harness. This is not a claim that every model
or Harness has native constrained decoding.

Completed `output` retains `role`, `text` and `artifacts`, adding `schema_version: 1`,
`validation`, optional `structured`, and `usage: null` when usage is unavailable.
Historical Run outputs may lack these new fields; they are not rewritten or retroactively
marked validated.
`validation.status` is `not_requested`, `valid` or `invalid`. Parsing first tries the entire
answer, then one complete final JSON object/array or final JSON code fence. The original
text is never modified. `validation.source` reports `whole_response`, `json_suffix` or
`json_fence`; applications requiring a JSON-only answer must additionally require
`whole_response`. Trailing non-JSON text is not silently discarded. Invalid JSON has code
`output_not_json`; JSON failing the schema has `output_schema_mismatch`. Validation
does not coerce values, remove properties, call another model or retry the task.
A Run can be completed with invalid output: external actions may already have happened.
Applications must check both execution state and validation status. Original text and
artifacts remain available. Output and the terminal event commit atomically.

Python accepts this field through `create_session(**definition)`; TypeScript exposes
it on `SessionInput` and `AgentInput`. Console's optional behavior editor, historical
initialization view, generated Python/TS code and Playground reuse preserve it.

## Consuming results safely

Treat these as two separate decisions: did execution finish, and can the application
consume its output? A failed validation does not prove the external actions failed.
Never resubmit a task with a new key just to obtain better formatting. Generated
Console Python/TypeScript programs print the retained output and exit with code 2
on output-validation failure (code 1 for execution failure). The journal and Session
are preserved; `--resume` reads the same Run without resubmitting it.

```python
run = api.run(run_id)
if run["state"] == "completed":
    output = run["output"]
    if output.get("validation", {}).get("status") == "valid":
        answer = output["structured"]
    else:
        original_answer = output["text"]
        # Surface a validation failure while preserving the completed execution.
```

```typescript
const run = await api.run(runId);
if (run.state === "completed" && run.output) {
  if (run.output.validation?.status === "valid") {
    const answer = run.output.structured;
  } else {
    const originalAnswer = run.output.text;
    // Surface a validation failure while preserving the completed execution.
  }
}
```

The optional schema is a validation contract, not a guarantee that the selected
model obeys it. No schema means the existing free-text experience is unchanged.
No native decoding support is inferred from an adapter's initialization support.

## Definitions and identity

Saved Agents already have immutable revisions and optimistic revision checks. Existing
Sessions retain their effective snapshot. New initialization digests use
`sha256-canonical-json-v1`, so JSON object key order does not change identity.
Historical snapshots retain their original digest; they are not silently rewritten. Direct creation remains available without an
Agent registry step. Behavior overrides on `agent_id` are rejected, including output
schema; ordinary environment overrides and explicit credential mode retain their existing
semantics. Reusing an existing Session creates a new direct definition, never mutates it.

Persona is behavioral guidance only. Agent id/revision identifies the definition;
Session/Run ids identify execution; tenant and authenticated principal come from server
request authentication. `origin` is caller-supplied correlation metadata, not authority.
Neither persona nor origin grants access to Tool accounts.

## Delivery and offline retention

Keep the same Session, input, origin and idempotency key after a lost submit response.
[Look up the original receipt](../sdk/README.md#lost-the-reply-to-a-run-submission) before considering another write.
An empty result can race a pending commit. Never infer that the task was rejected from that result.
Changed request content with the same key is a conflict. Fetch the known Run id to
recover results. Persist the last event cursor and resume after it; a client disconnect
does not cancel execution. Importing Runtime events deduplicates their sequence.

Before import, results and files depend on provider resource retention and the chosen
Sandbox lifetime. Offline execution is not indefinite storage. After import, output,
events and exported artifacts reside in control-plane storage and survive Session close.
No new webhook, callback listener, reverse tunnel or central execution service is required.
Explicit control-plane Tools remain online exceptions and must be shown as such in
preflight. Task-boundary pause does not promise arbitrary in-flight process restoration.
