# Self-host the control plane

Run your own control plane, database, and management access with your own cloud Sandbox/model accounts. The repository provides source startup and local compiled distribution; this guide does not assume published Docker images, Helm charts, or SaaS onboarding.

> Version scope: [November 20, 2026 development snapshot](../changelog.md#documentation-snapshot--november-20-2026).

## Choose a mode

Use local mode and the managed launcher on a trusted single-user machine; see [local workspace operations](local-workspace.md). Use hosted mode for an explicitly addressed deployment with configured identity and storage. Publicly binding local management is not a substitute for hosted identity setup.

A deployment needs Node 22.19+, PostgreSQL, the matching encryption key, API/Console, worker, and a separate preview listener when previews are used. The current main entry assembles API and worker together; there is no assumed separate worker CLI.

## Source and compiled distribution

Install source dependencies with `npm ci`. Maintainers can build:

```sh
npm run build:local -- /absolute/new-release-directory
```

In that directory, `npm ci --omit=dev` installs production dependencies. Local-mode management uses the included local scripts. The artifact includes compiled code, Runtime/Console assets, and locked dependencies, not your database or credentials. Building does not publish it.

## Hosted prerequisites

| Setting | Requirement |
| --- | --- |
| HEXAGON_DEPLOYMENT_MODE | `hosted` |
| DATABASE_URL | Provisioned and migrated database |
| HEXAGON_MASTER_KEY | Canonical base64 32-byte key matching encrypted data |
| HEXAGON_BOOTSTRAP_TOKEN | Valid Token for an existing database owner identity |

Supply secrets through private deployment configuration. Do not put actual values in examples or shell history. The bootstrap Token is not an arbitrary string: startup authenticates its existing owner identity. Hosted mode has no complete organization/login provisioning service; prepare identity through an appropriate supported migration or deployment process. An empty database and random Token are insufficient.

With identity, key, and database prepared, a source deployment runs:

```sh
npm ci
npm run db:migrate
npm run dev
```

The foreground dev entry does not provide process management, TLS, or backup. Configure those in your deployment environment and retain database/key storage. Configure management authentication and [outbound networking](networking.md). SDKs use explicit URLs and Tokens.

## Start and check in dependency order

1. Prepare the intended database, matching encryption key and existing owner identity. Run migrations against that target before serving traffic.
2. Verify outbound access to provider APIs and private Runtime transports. Sandboxes need direct egress to their models and local Tools, not a route back to the control plane.
3. Start the entry under your process supervisor. Check authenticated health for database and worker state, not merely whether a socket listens.
4. Configure and validate Sandbox/model connections, then run the required cloud task with each SDK. Check required preview behavior and retained artifacts separately.
5. After settling work and confirming cloud cleanup, restart the same deployment and verify retained records and credential decryption. Keep backup and recovery records before upgrades.

The [local compiled-distribution acceptance](../../../../testing/evidence/2026-11-18-local-beta-delivery.md) exercised production-only dependency installation, independent cloud tasks, workspace restore and subsequent tasks. It establishes one concrete local-mode deployment path. It does not establish a hosted identity bootstrap service, hosted production topology, multi-replica operation or a Kubernetes deployment. Hosted prerequisite validation is a narrower configuration contract; obtain deployment-specific evidence before claiming that topology is accepted.

## Acceptance

Verify migrations, authentication, API/worker health, Sandbox-to-model and Sandbox-to-Tool connectivity, model execution, private previews, retained artifacts, and confirmed cleanup. Verify records and decryption after restart. Test multi-replica, high availability, and capacity in the actual topology rather than inferring them from lease support.

Before upgrades, settle work and back up matching database/key material. SaaS organizations, billing, and managed operations are not automatically supplied by hosted mode. Sources: [mode validation](../../../../modules/deployment/mode.ts), [entry](../../../../apps/control-plane/main.ts), [distribution](../../../local-installation.md).

Next: [networking](networking.md), [identity and Tokens](access-control.md), [monitoring](observability.md).
