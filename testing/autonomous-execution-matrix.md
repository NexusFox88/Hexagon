# Autonomous Sandbox revalidation

This matrix supersedes historical proxy-era acceptance for disconnected execution. Provider integration, image compatibility and autonomous execution are separate claims. Daytona is excluded.

Each supported cell must exercise both Python and TypeScript, real MiniMax model requests and a real Sandbox-local Tool call. The managed control-plane process group is terminated only after Runtime accepts the invocation; its owned transport processes and sockets are closed too. After termination, the observer sends no provider or Runtime requests for at least 120 seconds (300 seconds for Codex, whose native tool-argument recovery exceeded the initial window). It then retrieves durable events and requires completion to predate reattachment; periodic reads cannot keep an otherwise sleeping provider alive. Earlier read-only polling and SIGSTOP quiet-window runs are retained as narrower evidence and marked `process_disconnect_unverified` until rerun. The control plane is then restarted. After reconnection, the SDK must retrieve the persisted result. Idle pause and new-task wake must retain an independently checked file and native conversation. Pi uses a 15-second idle threshold; Harnesses with independent provider filesystem reads use the normal 60-second threshold so that those reads do not race automatic pause. The configured threshold is retained in each private preflight report.

## Current scope

- Sandbox providers: Agent37, Blaxel, Boat, E2B, Fly Machines, Freestyle, Instabox, Modal, Sprites, Upstash and Vercel.
- Builtin Harnesses: Pi and OpenCode.
- Custom adapter representatives: the registered `custom.applications` Python source package on every provider, and `custom.oci-python` JSON-protocol image on OCI-capable providers. Aliases of the same image are not separate product engines; passes still apply only to the tested immutable version.
- OCI Harnesses: Codex, Hermes, OpenClaw and OpenCode, on providers that implement OCI images (E2B, Fly Machines and Modal).
- Aider is a single-turn editing adapter; tool use and native conversation restoration are not promised. Custom Harnesses must implement their declared contract; testing a sample is not certification of arbitrary user code.
- MiniMax protocols follow each Harness contract: Codex uses Responses; Hermes uses Chat Completions; Pi/OpenCode/OpenClaw require four separate cells: each SDK with Messages and Chat Completions. Earlier diagonal coverage is not a complete pass. Protocol support is not model-independent evidence.

## Execution

`npm run verify:serverless -- <provider> <harness> --autonomous`

Use `pi`, `opencode`, `oci-codex`, `oci-hermes`, `oci-openclaw`, `oci-opencode`, `custom.applications` or `oci-python`. Configure a verified Sandbox-local Exa connection with explicit guest credential delivery, or select it with `HEXAGON_ACCEPTANCE_TOOL_ID`. Long-lived model credentials require explicit guest delivery except when the implemented provider-native path is selected. No reverse tunnel is used.

For a targeted repair, append `--language=python` or `--language=typescript` and an explicit `--protocol=anthropic-compatible` or `--protocol=openai-compatible`. Protocol-specific journals preserve independent results. The other SDK result retains its original timestamps; prior attempts are archived before replacement. Independent filesystem inspection holds the Session lifecycle lock and retries only reads, never model or Tool execution.

Private reports and resource IDs are stored under `.local/autonomous-acceptance/`. Reports are saved before cloud operations and cleanup is recorded separately. Unsupported OCI providers are skipped explicitly; a failed execution is not an unsupported-provider determination. Historical evidence must not be presented as a pass for this new contract.

## Results

`session_pause_wake` records the Session state and successful subsequent task. `compute_pause_observation` is separate: `provider_operation_completed` means the connector completed its native pause/checkpoint operation; `unverified_provider_managed` means the automatic-standby provider exposes no confirmed compute-pause observation in this journey. Neither Session metadata nor elapsed time proves zero idle billing. File and conversation checks remain independent of that distinction.

[Current sanitized per-SDK/per-protocol results](expanded-autonomous-results.json) are generated from actual private journals, with exact Harness versions and image digests where applicable. [Repair and verification evidence](evidence/2026-11-29-expanded-autonomous-matrix.md) records failures and reruns.

Revalidation is in progress. No provider-wide autonomous certification is claimed. Until a complete report is recorded, a combination is unverified for this contract. The earlier Vercel/Pi disconnected TypeScript and Python pause/wake observations remain narrower evidence, not a full dual-SDK disconnected matrix pass.

## Expanded result-contract revalidation (2026-11-29)

See [the cross-product plan](../docs/plans/2026-11-29-expanded-autonomous-matrix.md). `npm run verify:autonomous -- --plan-only` generates capability-based classifications without allocating resources. The execution runner requires the result contract, actual process disconnection, file/conversation recovery and confirmed cleanup. Missing registrations remain unverified; absent adapter/protocol/Tool capabilities are unsupported for this journey. Codex Responses requires a separate protocol scope and must not silently replace either requested protocol.
