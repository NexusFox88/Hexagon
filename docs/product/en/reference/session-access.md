# Session environment, authorization

Use these operations to inspect effective environment values, compare pinned and current connection authorization, revoke a binding within one Session, or inspect model credential delivery. They do not edit a Session's pinned configuration or replace Provider credentials.

> Version scope: [November 20, 2026 development snapshot](../changelog.md#documentation-snapshot--november-20-2026).

Paths include `/v1`. All operations enforce tenant ownership. These operations require owner identity; the retired access-grant endpoints are not available. Examples use a trusted backend token and `HEXAGON_API_URL` without `/v1`. Treat environment responses as private data.

## Read the effective environment

`GET /v1/sessions/{id}/environment` returns **200**, `{env:{...},scope:"agent_process",mutable:false}` and `Cache-Control:no-store`. It decrypts saved ordinary environment values; an empty environment returns `{}`. This is not the redacted initialization endpoint and is not a list of protected Provider/model secrets. There is no update operation here.

```sh
umask 077
curl --fail-with-body --silent --show-error \
  -H "Authorization: Bearer $HEXAGON_API_TOKEN" --output session-environment.json \
  "$HEXAGON_API_URL/v1/sessions/$HEXAGON_SESSION_ID/environment"
```

Run in a private directory and check curl's exit status before reading the response; failed responses can also be saved. Prefer `/initialization` if you only need environment names and a historical configuration snapshot.

## Inspect current authorization

`GET /v1/sessions/{id}/authorization` returns **200**, `{session_id,connections:[...]}`. It evaluates currently stored connection/Secret/revocation state; it does not call providers or verify live credential validity.

```sh
curl --fail-with-body --silent --show-error \
  -H "Authorization: Bearer $HEXAGON_API_TOKEN" \
  "$HEXAGON_API_URL/v1/sessions/$HEXAGON_SESSION_ID/authorization"
```

Each connection contains `id`, `name`, `kind`, `pinned_version`, `current_version`, nullable `secret:{id,name}`, `raw_secret_in_sandbox` (true for explicitly opted-in model or Sandbox Tool guest delivery), nullable `revoked_at` and `state`. Secret metadata does not include its value. State precedence is:

1. Session-specific revocation → revoked.
2. Deleted connection → deleted.
3. Disabled/not-ready connection, or disabled/deleted managed Secret → unavailable.
4. Non-Tool or Sandbox-local Tool connection whose version differs from the pinned version → changed.
5. Otherwise → ready.

Explicit control-plane Tool version differences do not use the changed classification: the broker checks the current connection before dispatch. Sandbox-local Tool versions are pinned and cannot silently rotate underneath a Session. Ready is a local authorization observation, not a successful external call. Missing/foreign Session returns `404 session_not_found` for environment and authorization reads.


`revocation_scope` is `future_invocations` for direct model and Sandbox-local Tool access, and `before_dispatch` for explicit control-plane Tools. Revocation cannot retract a credential already delivered to a guest or undo an in-flight external call.

## Revoke a Tool binding

`DELETE /v1/sessions/{id}/connections/{connectionId}` revokes the bound Tool for this Session and returns the current authorization. This requires owner identity and tenant ownership. It does not delete the shared connection, retract already delivered guest credentials, or alter historical results.

## Removed proxy grants

`POST/GET /v1/sessions/{id}/access` and `DELETE /v1/access/{id}` are removed. Use Tool connections for HTTP calls. Model calls target the real upstream with explicit `credential_mode`. See repository `docs/secret-management.md`.
