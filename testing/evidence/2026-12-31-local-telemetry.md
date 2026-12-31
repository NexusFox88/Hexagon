# Local usage telemetry verification

Tested on macOS with Node 24.8.0 and a temporary PostgreSQL cluster on a private Unix socket. No customer or production analytics events were sent during verification.

## Verification gate

- `npm run verify` with a dedicated TEST_DATABASE_URL passed twice. The final run passed 433 tests across 127 files, including the source-language check. The eight telemetry tests include a subprocess running the Worker suite.
- `node --test tooling/telemetry/worker.checks.mjs` passed all six Worker checks. The relay reconstructs the upstream payload, filters event names and fields, rejects privacy signals, bounds retries at the client and retains only aggregate health counts.
- `./hexagon telemetry status` on a fresh preference directory reported default-on and enabled. Preview printed a placeholder ID. A separate temporary home verified that disable survives reset and that both command entry points share the same setting.
- `wrangler deploy --dry-run --config tooling/telemetry/wrangler.json` bundled the relay and recognized both rate limiters and the Durable Object. A local Wrangler runtime with a temporary health key and no capture token returned 404 without authentication and 200 with it. GPC, an extra prompt property and a valid synthetic event returned 403, 400 and 503 respectively. Counters showed one rejection, one unavailable probe and zero ordinary events.

## Application round trip

Built the local distribution with `npm run build:local` and a synthetic semantic release tag. Started the compiled managed service in a temporary home with an isolated database. A test-only Node preloader routed the fixed collector URL into the Worker handler and intercepted PostHog at the fetch boundary. The receiver checked IP masking and the disabled GeoIP and profile settings. The SDKs and control plane used actual local HTTP and PostgreSQL.

The first start printed the notice and produced no event. A tracked external job from each packaged SDK produced exactly four events, external_start and external_finish for python and typescript. Repeating those jobs with DNT left the count at four. Disabling while the service was up and repeating the jobs also left it at four. Re-enabling and restarting produced one service start, for five total. A CI restart and two more jobs left the count at five. Both database and managed service stopped.

The Worker was tested locally. The upstream receiver was simulated. The dedicated production Worker was absent at the read-only Cloudflare check. No production deployment, analytics project configuration, live ingest, cloud sandbox run or package release is claimed.
