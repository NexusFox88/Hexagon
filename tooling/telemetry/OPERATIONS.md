# Hexagon usage relay

This service is independent of the application and the marketing website. Traffic goes from a managed loopback control plane to a Cloudflare Worker and PostHog US. See [the client contract](../../docs/telemetry.md). The SDKs contain no capture keys.

## Before deployment

Use a dedicated Worker, PostHog project and random health key. Check the Cloudflare account, its workers.dev subdomain and rate-limit namespace allocation. The sender and probe are pinned to `hexagon-telemetry.gobare-website.workers.dev`. If the account has another subdomain, update both and the public documentation before building a release. Do not point Hexagon at another product's relay.

From the repository root, run the offline checks. The directory contains no production secrets.

```sh
node --test tooling/telemetry/worker.checks.mjs
node tooling/telemetry/probe.mjs
npx vitest run testing/telemetry.test.ts testing/source-language.test.ts
cd tooling/telemetry
WRANGLER_SEND_METRICS=false wrangler whoami
WRANGLER_SEND_METRICS=false wrangler deploy --dry-run
```

## Deploy and check

For an approved deployment run these commands in `tooling/telemetry`. Enter secrets at the private prompt, never as flags. Use a PostHog project ingestion token, with a separate health bearer value. No personal API key or analytics read permission is needed by the Worker.

```sh
export WRANGLER_SEND_METRICS=false
wrangler deploy
wrangler secret put POSTHOG_PROJECT_TOKEN
wrangler secret put HEALTH_KEY
wrangler secret list
node probe.mjs --live
```

The live probe sends one synthetic event. A 202 means the upstream HTTP request succeeded. Use the returned UUID to check ingestion. Confirm the event has exactly one row, the reserved test identity, a placeholder IP, GeoIP disabled and person processing disabled. Never send a task to test analytics. Check the sender release tag and public endpoint before shipping a local bundle.

```sql
SELECT uuid, timestamp, distinct_id, properties.$ip, properties.$geoip_disable,
       properties.$process_person_profile
FROM events
WHERE event = 'hexagon_usage_v1'
  AND distinct_id = 'hexagon-00000000000000000000000000000001'
  AND timestamp >= now() - INTERVAL 1 DAY
ORDER BY timestamp DESC
LIMIT 10
```

## Health

The private endpoint accepts GET /health with a Bearer health key. Missing or incorrect authentication returns 404. Keep a dedicated key in a private directory outside the repository. This example reads a file with mode 0600 and refuses redirects by using a single HTTPS request.

```sh
python3 - <<'PY'
from pathlib import Path
from http.client import HTTPSConnection
import json
key = Path.home() / '.config/hexagon-telemetry-build/health.key'
assert key.is_file() and not key.is_symlink() and key.stat().st_mode & 0o077 == 0
conn = HTTPSConnection('hexagon-telemetry.gobare-website.workers.dev', timeout=6)
conn.request('GET', '/health', headers={'Authorization': 'Bearer ' + key.read_text().strip()})
res = conn.getresponse()
if res.status != 200:
    raise SystemExit(f'health returned {res.status}')
print(json.dumps(json.load(res)['totals'], indent=2))
PY
```

The SQLite Durable Object holds 24 UTC hour slots. Health totals count HTTP attempts, including retries. There are separate usage, probe and unclassified buckets. Rejected payloads have invalid headers or fields. Limited requests hit a quota. Unavailable means missing configuration or a failed limiter. Forwarded means PostHog acknowledged the request. Upstream failures include timeouts and upstream 429s. DNT and GPC refusals are uncounted. The relay has no request logging binding, no payload store and no client read API. PostHog retention is independent of the counter window.

## Recommended views

Use these as PostHog SQL insights. Also exclude any internal test IDs from historical data. Run manual tests with `HEXAGON_TELEMETRY=0`. Treat dev builds separately. Never use a public relay as proof of user identity or billing.

Daily usage excludes service starts. Exclude quickstart when reviewing application SDK usage.

```sql
SELECT toDate(timestamp) AS day, properties.surface AS channel, properties.version AS build,
       uniqExact(distinct_id) AS active_configs, uniqExact(uuid) AS events_seen
FROM events
WHERE event = 'hexagon_usage_v1'
  AND distinct_id != 'hexagon-00000000000000000000000000000001'
  AND properties.surface != 'service'
  AND timestamp >= now() - INTERVAL 30 DAY
GROUP BY day, channel, build
ORDER BY day DESC, active_configs DESC
```

For activation, compare the number of configurations that submit work, observe a completed task or download an artifact. Split by surface. External tasks have a separate start and finish path. The same configuration can contribute to more than one group. These counts do not establish task-level conversion.

```sql
SELECT properties.surface AS channel, properties.operation AS action,
       properties.result AS outcome, uniqExact(distinct_id) AS configs,
       uniqExact(uuid) AS events_seen, max(timestamp) AS latest
FROM events
WHERE event = 'hexagon_usage_v1'
  AND distinct_id != 'hexagon-00000000000000000000000000000001'
  AND timestamp >= now() - INTERVAL 30 DAY
GROUP BY channel, action, outcome
ORDER BY configs DESC, events_seen DESC
```

Use the 7-day and 30-day return counts below for repeat use. An installation may rotate its ID or share one ID across several projects.

```sql
SELECT count() AS active_30d,
       countIf(last_use >= now() - INTERVAL 7 DAY) AS active_7d,
       countIf(last_use >= now() - INTERVAL 1 DAY) AS active_24h,
       countIf(active_days >= 2) AS repeat_30d
FROM (
  SELECT distinct_id, max(timestamp) AS last_use, uniqExact(toDate(timestamp)) AS active_days
  FROM events
  WHERE event = 'hexagon_usage_v1'
    AND distinct_id != 'hexagon-00000000000000000000000000000001'
    AND properties.surface != 'service'
    AND timestamp >= now() - INTERVAL 30 DAY
  GROUP BY distinct_id
)
```

## Incident handling

Disable this Worker's public entry point to stop ingestion. Rotate the affected secret and repeat the synthetic check before restoring service. Clients drop failed deliveries after at most one retry. For a single machine, run `hexagon telemetry disable`. The launcher stores an off marker and new deliveries stop even while the process is running.
