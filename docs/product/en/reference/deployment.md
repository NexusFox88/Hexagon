# Local deployment settings API

Owner-only local-workspace operations configure outbound connectivity. Hosted deployments use process environment configuration. Public credential ingress and its retry/stop APIs have been removed.

`GET /v1/deployment` returns `config`, `revision`, `restart_required` and `environment_overrides.proxy`. `PUT /v1/deployment` accepts `{config,expected_revision}` with the revision from GET. Configuration replaces the previous value; concurrent stale writes are rejected.

```json
{"config":{"no_proxy":["api.instabox.sh"]},"expected_revision":"REPLACE_WITH_REVISION_FROM_GET"}
```

`outbound_proxy` is an optional HTTP(S) origin without URL credentials, path, query or fragment. `no_proxy` is an array of up to 128 host patterns. Saved files use private permissions and atomic replacement. Restart after saving. Legacy ingress settings are ignored on read and are never used to start a tunnel. New writes must not contain ingress settings.

SDKs: Python `deployment()` / `update_deployment(config, expected_revision)`; TypeScript `deployment()` / `updateDeployment(config, revision)`. There is no `retry_ingress` / `retryIngress` method.
