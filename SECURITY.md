# Security boundaries and reporting

Use [GitHub private vulnerability reporting](https://github.com/NexusFox88/Hexagon/security/advisories/new) to reach the repository maintainers. Keep credentials and sensitive details out of public issues. This developer preview does not offer a response-time SLA.

## Trust model

The control plane is trusted with encrypted provider/model/Tool credentials and cloud resource authority. Database ciphertext and the matching master key must be protected separately and backed up together. Local discovery and browser bootstrap are local-workspace conveniences, not anonymous hosted access. Hosted mode requires explicit credentials and appropriately protected management access. Do not expose local management listeners to the internet.

BoxLite uses a local VM. The guest has outbound network access and can reach services bound to host loopback. Authenticate those services and only run trusted code with a dedicated model key.

Cloud Sandbox isolation is provided by the selected provider. Guest code and Harness plugins are untrusted relative to the control plane. Sandbox provider management credentials remain outside the guest. Model keys use explicitly selected provider-native injection where implemented, or explicit guest delivery. Authenticated Sandbox-local Tools currently require guest delivery; there is no universal Tool-native credential isolation backend.

Guest-held credentials can be read or copied by task code. Operation selection in the managed Tool adapter does not constrain arbitrary code possessing the same upstream key. Use upstream scopes and revoke/rotate upstream when necessary. Disabling or revoking a Hexagon binding blocks later delivery, not already held authority. Provider-native policies may remain until replaced or the resource is destroyed. Persona/identity text never grants account access.

No credential-only ingress or reverse tunnel is required. Ordinary model and Tool execution stays inside the Sandbox; control-plane Tools are an explicit online-dependent exception for private endpoints and per-call approval. Runtime observations originate in the guest and are not a tamper-proof audit.

Provider network policies and native pause semantics vary. A paused Session is not proof of zero billing. Pause/wake is a task-boundary contract, not universal in-flight checkpointing. Control-plane-enforced expiry and reconciliation cannot run while every control-plane process is offline; provider lifetimes remain authoritative.

## Failure and diagnostics

Unknown creates, writes and deletes remain unknown until exact remote evidence resolves them. Do not delete local operation records or blindly repeat external writes to make a dashboard green. Close Sessions and verify cleanup before planned downtime. Follow [backup/restore](docs/local-installation.md); restoring an untrusted archive is unsafe.

For reports include release version, OS, Node/Python versions, sanitized error code, operation stage and steps using fake data. Never attach owner.json, master.key, deployment backups, raw environment dumps, request payloads or unreviewed logs/screenshots. Private resource IDs may be shared only through the eventual private reporting channel. The release scanner is defense in depth, not proof that arbitrary logs contain no secrets.

Existing tests cover tenant boundaries, local/hosted access, credential handling, approvals and lifecycle fencing. They are not an independent penetration test or a blanket security certification.
