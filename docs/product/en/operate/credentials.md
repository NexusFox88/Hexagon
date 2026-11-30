> Current contract: model keys use explicit provider-native isolation or opted-in guest delivery. Storage encryption alone is not guest isolation. No credential proxy or reverse Sandbox ingress exists.

# Manage and rotate protected credentials

Identify what you are changing: an application Token, upstream credential, registry Secret, or database encryption key. They have different lifecycle operations.

> Version scope: [November 20, 2026 development snapshot](../changelog.md#documentation-snapshot--november-20-2026).

See [access control](access-control.md) for application Tokens. This page covers managed Secrets referenced by protected connections. Values are write-only through the API, not retrievable backups.

## Inventory dependencies

Query `secret(secret_id)` for metadata and dependent connections/Harnesses. Record readiness, enabled state, active Sessions, and cleanup responsibilities. Settle work before planned rotation. Upstream revocation remains an upstream operation; Hexagon does not automatically remove account permissions there.

## Replace and revalidate

With an owner client and private environment input:

```python
import os
client.update_secret(secret_id, value=os.environ['REPLACEMENT_SECRET'])
for connection_id in dependent_connection_ids:
    result = client.validate_connection(connection_id)
    if result['status'] != 'ready':
        raise RuntimeError('Dependent connection remains disabled')
    client.update_connection(connection_id, enabled=True)
```

```typescript
const replacement = process.env.REPLACEMENT_SECRET;
if (!replacement) throw new Error('Missing replacement secret');
await client.updateSecret(secretId, { value: replacement });
for (const id of dependentConnectionIds) {
  const result = await client.validateConnection(id);
  if (result.status !== 'ready') throw new Error('Dependent connection remains disabled');
  await client.updateConnection(id, { enabled: true });
}
```

Dependency IDs come from the prior reference inventory. Changing value or enabled state transactionally disables dependent connections, clears validation, and increments versions. Revalidating the list is not one transaction; retain partial progress on failure.

Create fresh Sessions for the new policy version. Do not assume old pinned invocations migrate automatically. Already-admitted upstream operations may finish and cannot be undone through revocation.

## A two-connection rotation example

Suppose one managed Secret is referenced by model connection A and Tool connection B. Record both connection IDs and versions before changing the value. The update copies the replacement into each dependent connection's encrypted credential, moves each to draft/disabled, clears validation and increments its version. A name-only Secret edit does not perform this dependent-connection invalidation.

If A validates but B fails, enable only A after its successful check and leave B disabled. Record the partial result; do not mark the rotation complete or replay an interrupted business write to test B. After fixing B's upstream access, validate and enable it explicitly. Use new Sessions for the changed model connection versions and confirm real authorized access plus cleanup.

Model invocation creation checks the pinned connection version. Native provider policies can remain active until replaced or the resource is deleted; Hexagon does not promise per-request immediate revocation. Explicit guest delivery permits the harness to copy the key, so rotate/revoke that key at the upstream provider. Disabling a Hexagon connection alone cannot invalidate an upstream credential. Sandbox-local Tool credentials follow the same future-invocation boundary. Only explicitly control-plane-executed Tools use per-dispatch broker authorization.

The metadata dependency list is an inventory aid, not proof that no other work exists: its Session view is bounded and selected through pinned connection definitions. Reconcile active work and resource cleanup independently. This example is a proposed rotation exercise; it was not run against a live upstream in this review.

The [dedicated connection replacement exercise](../../../../testing/evidence/2026-11-20-docs-credential-rotation-cloud.json) replaced an inert test credential with an authorized model credential, observed the draft/disabled version change, revalidated and enabled it, and completed a new Vercel/Pi task. The Session closed, create/delete operations completed, and the test connection was deleted; the original shared connection version was unchanged. This demonstrates Hexagon connection credential replacement, not upstream account key issuance/revocation or encryption-key rotation.

## Disable, delete, and registry references

Disabling does not delete the upstream account. Undeleted connection or Harness image references prevent deletion with `secret_in_use`. Do not bypass this by editing database references.

Registry Secrets serve permitted image pull paths and are read for subsequent provisioning, not injected as ordinary Agent environment. Verify new pulls, private-registry capability, and existing registration references separately.

## Encryption key recovery

These APIs rotate upstream values, not the encryption master key. They do not expose a general master-key rotation workflow. Replacing master.key or hosted HEXAGON_MASTER_KEY can make existing encrypted data unreadable; do not try it as troubleshooting.

Back up matching database, key, and deployment identity privately. Logical Secret deletion may retain historical encrypted envelopes; it is not physical erasure.

Verify new Sessions can access the selected service, revoked bindings cannot create new invocations, dependencies are individually revalidated, and secret values are absent from logs. Guest delivery intentionally exposes credentials to task code; only an implemented native injection path can claim isolation from the guest. Sources: [managed Secrets](../../../../modules/credentials/managed-secrets.ts), [credential boundary](../../../secret-management.md). Next: [connection lifecycle](../build/connection-lifecycle.md), [backup and restore](backup-restore.md), [security boundaries](../concepts/security-boundaries.md).
