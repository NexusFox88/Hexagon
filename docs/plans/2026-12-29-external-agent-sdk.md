# External agent SDK and reviewed delivery

Product plan · 2026-12-29 · source preview

## Customer outcome

A developer with an existing streaming agent keeps the agent, UI, credentials and scheduler. They can put one stable job on the timeline in five lines or fewer, close the viewer and return on another device. A developer shipping code can review a patch, run local tests, request a repair and open one draft PR from the approved push. The agent never receives repository publication credentials.

The first reference consumer is the pinned public DevPilot application. A second consumer counts lines without using a model, Git or a runner. No provider, prompt, test framework, mobile framework or repository belongs in the control-plane schema.

## P0 commitments

| Work | Public contract | Acceptance gate |
| --- | --- | --- |
| P0.1 External Agent | Python and TypeScript job handles built on the existing tenant, executor and external ID. Resume using the same input. | Repeating a job returns the same run. Reopening observation never starts an executor. Competing claims cannot both enter the same phase. |
| P0.2 Mapping and recovery | Consume a lazy event source. Retain event kinds by default and drop payloads. Support application projections with explicit source IDs. Save viewer state before delivery and reopen after a lost connection. | Raw tokens, arguments and output stay out of default history. A failed write cannot trigger a second model call. Prove replay and cancellation in both SDKs. |
| P0.3 Workspace | Prepare a tracked text diff from an isolated checkout, a named test command with JUnit, and an optional local repair integration. Keep paths and executables on the device. | Inspect the exact patch. Confirm expected red, repair from real feedback, reject stale approval, then green. Verify check, commit and push as separate decisions. A rejection leaves the original tree intact. |
| P0.4 GitHub | Create an explicitly requested draft against a named base on the trusted host after a confirmed push. Bind repository, branch, revision and SHA. Reconcile a missing receipt by reading GitHub. | A wrong remote, changed head, absent push or stale approval blocks creation. A second request returns the existing PR. Unknown outcomes never cause an automatic second POST. |

## P1 commitments

| Work | Implementation and validation |
| --- | --- |
| P1.1 Examples | Ship short Python and TypeScript examples, standalone ReAct and Claude Code mappings, a real upstream adapter and reproducible commands. Keep provider setup in tests. |
| P1.2 Native hosts | Run the installed SDK journey on Ubuntu and Windows with a dedicated database, paired runner and real Git. Exercise pinned upstream endpoints and real inference where available. Report each OS, model, browser and delivery step independently. A fixture or a prerecorded response never qualifies as a real model call. |
| P1.3 Mobile recovery | Ship a browser and React Native compatible entry point with injectable storage and transport. An authenticated application backend projects scoped events. Handle app suspension, duplicate frames, missing IDs, a stale tenant, cancellation and completion. No Node runtime or owner token on the phone. Exercise DevPilot's original stream functions in Chrome and document the native device boundary. |

## Delivery sequence and decisions

1. Freeze the existing low-level protocol and write failure cases. Add both handles, projection and a resumable reader. A caller that owns an existing scheduler can keep explicit event IDs.
2. Build the workspace and PR helpers around the existing device ledger. Preview the exact revision in the current Console. No additional approval surface or automatic merge. Use a private QA repository with a fixed red baseline.
3. Move the upstream adapter onto the public SDK. Run live initial and repair requests independently. Interrupt a viewer during execution and inject a missing delivery receipt. Reopen every completed run. Reconcile duplicate PR requests.
4. Validate both installed packages, primary source checks, public identity, browser and native workflows. Release source and matching artifacts only after verification. Keep private logs and resource IDs off GitHub.
5. Publish a result ledger separating real services, host-native checks, deterministic checks and remaining cases. Revert the additive SDK changes if the existing runner journey regresses. Preserve accepted Git objects and reconcile remote effects before any recovery.

## Exit criteria

Two independent real engines, two reviewed patches, exactly two alternative PRs, no unapproved actions, no duplicate model starts from reconnects, no leaked credentials, unchanged original tests and no unrelated branch changes. The API must support a third agent by mapping its events and supplying a local command without modifying Hexagon. Adoption by an external maintainer and physical mobile coverage require separate evidence.
