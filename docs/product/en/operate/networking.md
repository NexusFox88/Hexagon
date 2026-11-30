# Network direction and outbound connectivity

The control plane initiates cloud resource operations and Runtime requests. The Sandbox harness connects directly to the configured model endpoint. Hexagon has no credential ingress, model forwarding listener, automatic public tunnel or Sandbox callback requirement.

## Model credential delivery

Select `credential_mode: "provider_native"` to require a provider egress implementation that injects the key outside the guest. Unsupported adapters fail preflight. Select `"sandbox"` explicitly to permit the model key in the harness process. Neither mode changes the upstream model endpoint to a Hexagon URL. There is no automatic downgrade.

## Control-plane outbound proxy

Console Settings → Network accepts optional `outbound_proxy` and `no_proxy`. Explicit HTTP_PROXY/HTTPS_PROXY/NO_PROXY environment settings take precedence. Loopback bypasses the proxy. This only configures control-plane networking, not cloud guest networking.

```json
{"no_proxy":["api.instabox.sh"]}
```

Save with revision checking and restart the local service. Legacy saved ingress fields are ignored on read and removed on the next save. No cloudflared installation or public HTTPS credential origin is required.

## Tools, previews and authorization

Ordinary Tools execute within Runtime and contact their external services directly. Explicit control-plane Tool bindings use ToolBroker: it pulls requests and delivers results after authorization/approval. That exception requires the control plane online, but no inbound Sandbox connection. Private previews continue to use control-plane initiated provider transports and a browser-facing authorized preview listener. OAuth redirects are browser/account authorization traffic, not Sandbox callbacks.

Sandbox allowlists must allow the actual model host. A successful control-plane connection check does not prove guest egress; verify with a real task. See [Sandbox policy](../build/sandbox-policy.md), [private previews](../build/private-preview.md), and repository [credential delivery](../../../secret-management.md).
