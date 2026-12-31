# An issue gets two wakes

Use this external adapter on a self-hosted Paperclip server. A scheduler continuation and a human retry can arrive with different heartbeat IDs. Both look up the same operator-assigned round.

1. Follow the [binding setup](https://github.com/NexusFox88/Hexagon/tree/sdk-v0.3.0/examples/integrations). Set `HEXAGON_PAPERCLIP_BINDING` in the server process to the absolute path to your private binding module.
2. In the instance's adapter manager, install the **local directory** containing this package. Use an administrator-owned path. Restart the server if it was already running. The module exports `createServerAdapter()` and uses the type `hexagon`. Managed installations may prohibit external code.
3. Assign a test issue to the configured agent. The adapter checks company, agent and issue through the binding. It refuses a missing assignment or conflicting issue and task IDs.
4. For a gated assignment, two wakes before approval must produce zero reports. Grant approval in Hexagon and wake the same task. Reopening the issue must leave exactly one report. Changing the generation cannot use an earlier grant.
5. To remove it, pause wakes, resolve pending effects, switch the test agent back, uninstall the local adapter, remove the binding setting and revoke its test credential.

An optional cleanup callback uses a separate receipt. If cleanup loses its acknowledgement, inspect that resource before resolving the cleanup operation. The primary effect stays recorded. This adapter does not change Paperclip's process adapter, scheduler or Retry button.
