# Local usage telemetry

Hexagon measures which clients reach a Session, submit work and observe a result. The managed local control plane sends a small set of events. New preference directories default to on, including an upgrade that has no previous telemetry setting. The first managed startup prints a notice and skips its startup event. Subsequent eligible actions can send events immediately.

## Control collection

To prevent collection from the beginning, set `HEXAGON_TELEMETRY=0` before starting Hexagon. An existing service keeps the environment it started with. Use the persistent disable command to stop future sends without restarting it.

```sh
./hexagon telemetry status
./hexagon telemetry preview
./hexagon telemetry disable
./hexagon telemetry enable
./hexagon telemetry reset
```

With a managed Linux install use `hexagon` on your PATH. In a source checkout or a local Node distribution use `npm run local -- telemetry disable` and the same subcommands. On Linux, use the environment variable before the initial runtime download.

- Status reads the preference and current shell overrides. It cannot inspect a different process's environment. Preview shows a placeholder ID and never makes a request.
- The preference is shared by workspaces under one OS user. It lives at `~/.hexagon/telemetry/usage-v1` with a private directory and file (0700 and 0600 on Unix). Disable replaces the random ID with an off marker. Reset rotates an active ID and cannot turn collection on. An empty existing directory, damaged preference or unsafe permissions suppress sending. Keep the directory when opting out.
- Before every attempt the sender checks the current ID. Disabling cannot recall a request already in flight or erase previously received events. The receiving PostHog project's retention settings apply.
- `DO_NOT_TRACK=1`, `DNT=1`, `SEC_GPC=1`, CI environments and test mode suppress collection. Browser requests with DNT or Sec-GPC set to 1 are excluded. An environment variable cannot override a saved opt-out.

## What crosses the network

Only a loopback control plane launched by the managed local launcher sends events. Hosted deployments, raw server starts, guest runtimes and SDKs do not send requests to the collector. A local SDK supplies a fixed client label and can pass a privacy signal to the control plane. Explicit API clients and earlier SDKs may appear as `api`.

Each HTTPS POST to `https://hexagon-telemetry.gobare-website.workers.dev/v1` has a fresh event UUID and the following fields.

| Field | Values |
| --- | --- |
| id | Random 128-bit identifier for this preference, unrelated to identity and authentication |
| surface | service, api, console, quickstart, python or typescript |
| operation | Fixed name from the [allowlist](../modules/telemetry/events.json), such as session_create or run_submit |
| result | ok, error or cancelled for a cancelled Run observation |
| version | Release version from the build manifest or dev |
| os, arch | Coarse platform and CPU family |

No prompts, instructions, customer content, code, file names, command lines, resource IDs, accounts, model settings, provider names, credentials, URLs from requests, request bodies or raw errors are included. The random ID allows operations to be linked across visits. Cloudflare can see the network IP at ingress. The Worker rebuilds each event for PostHog US, drops incoming headers, sets the IP property to 0.0.0.0 and disables GeoIP and person processing.

## How to read the numbers

- A successful submit means the API accepted a request. Replaying an idempotency key can count again. A connection that failed validation counts as an error even when the API replied 200.
- `run_observed` records the first authenticated terminal Run read retained by a bounded local cache. It forgets after 1,024 unique observations or a restart. Stream-only consumers can be missed. No Run ID is sent. Completion rates cannot be inferred by dividing observations by submissions.
- `external_finish` records acceptance of a finish request regardless of the job outcome. `artifact_download` counts HTTP responses and cannot confirm a human opened the file.
- The sender has four in-flight slots, no disk queue, a 5.5-second timeout and at most one retry for transport errors or 5xx responses. It keeps the same event UUID. Saturation or exit can drop events.
- Counts reflect reporting configurations. A user can run multiple installations. Labels can be spoofed and a test harness can use a real SDK. Only independent confirmation establishes product adoption.
