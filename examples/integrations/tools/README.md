# Check a file in Goose and reopen the result in OpenClaw

Both clients can use one [operator assignment](../README.md#one-check-in-two-hosts). A tool request takes no arguments. The operator chooses the file and review round. A caller cannot supply a path, token, tenant or command.

Use the current checkout for the adapters. Install the 0.3.0 SDK alongside the private `check.mjs` binding. Keep `client.json`, `task.json` and all receipts there, outside the plugin and the project being checked. Each user needs an isolated profile and assignment.

## Install a private copy

From the repository root, choose a persistent directory you own. Install dependencies inside it. OpenClaw can reject a linked dependency that points outside the plugin.

```sh
tools="$HOME/.hexagon-check-tools"
mkdir -m 700 "$tools"
cp examples/integrations/tools/{adapter.mjs,checks.mjs,openclaw.mjs,openclaw.plugin.json,package.json} "$tools/"
npm --prefix "$tools" install --ignore-scripts
```

## OpenClaw

Use a dedicated Gateway profile. Set `HEXAGON_CHECK_BINDING` in the Gateway environment to the absolute path to the private `check.mjs`. The CLI needs the same setting for runtime inspection.

```sh
export HEXAGON_CHECK_BINDING=/absolute/private/check.mjs
openclaw plugins install --link "$tools"
openclaw plugins inspect --runtime --json hexagon-check-tools
```

Version 2026.12.24 prompts for local source trust and capability consent. Read the source and requested capabilities before accepting either prompt. Restart the Gateway after installation. Check the runtime diagnostics and the names of both tools. A plugin can load successfully while its tools fail registration.

Start with only `check_status` allowed. Add `run_check` for the authorized owner when ready. The plugin requires a current invocation in an admitted run or request. Calling a tool factory directly from an inspection script cannot authorize a write.

## Goose

In an isolated profile, register a stdio extension named `hexagon`. Use absolute paths for the executable and both arguments.

```text
/absolute/node /absolute/.hexagon-check-tools/adapter.mjs /absolute/private/check.mjs
```

Goose 1.64.0 exposes these as `hexagon__check_status` and `hexagon__run_check`. Limit access to that profile. Keep write approval enabled for protected work.

## Try a handoff

1. Call `check_status` on a fresh assignment. Expect `not_started`.
2. Call `run_check`. For a protected round, inspect the pending request in the Hexagon Console and approve that exact generation. Invoke it again after approval.
3. On a valid JavaScript file, expect `applied`. Close the first client and reopen the assignment in the other. Call `run_check` twice and read the status again. There should be one new report in the private directory.
4. An active operation needs evidence from the executor and destination. Do not change the round to get past a missing acknowledgement. If a tool reports that the check is unavailable, inspect the original receipt before taking further action.

To remove the integration, stop new calls and reconcile pending writes. Remove the Goose extension, uninstall `hexagon-check-tools` from the dedicated OpenClaw profile, remove its environment setting and restart the Gateway. Revoke the application credential when all clients have stopped using it.
