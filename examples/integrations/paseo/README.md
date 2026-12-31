# Reopen a check from the same conversation

Run `npm install --ignore-scripts` in this directory. Create the [operator binding](../README.md) first. Add the following provider to an isolated Paseo profile. Merge the entry into the existing providers object. Use absolute paths and keep the history database under a private directory with mode 0700.

```json
{
  "agents": {
    "providers": {
      "hexagon": {
        "extends": "acp",
        "label": "Hexagon",
        "command": ["/absolute/node", "/absolute/acp.mjs", "/private/check.mjs", "/private/history.db"]
      }
    }
  }
}
```

Send `check`, close the observer and reopen the same conversation after restarting the daemon. Send `status` to read the recorded outcome. If you use approval, approve the matching request first, then send `check` again. An interrupted job stays pending if verification is missing.

The provider supports only `check`, `status` and `help`. The host owns the work. The private SQLite history stores only those verbs and the short replies. Loading it replays the same session and working directory without invoking a tool. A changed assignment requires a new session. An explicit cancellation interrupts the observer and signals the callback. It makes no claim that a remote executor stopped.


## T3 Code 0.1.18

In **Settings → Providers → Add provider → Set up manually → Run a local command**, set the program to the absolute Node executable. Enter the same three paths as separate arguments, in order. Choose that provider in a disposable project and send `check`. Restart the T3 server, reopen the same thread and send `status`, then `check`. The report count must stay at one.

T3 can propose a newer ACP version. This adapter responds with version 1. T3 also wraps the first request in a user-request block and can attach a tool-origin notice on later turns. Only an exact supported command is accepted. Neither the wrapper nor the notice can approve a task. Keep authorization in the binding.

## Zed 1.33.0

Install the ACP dependencies as above. Merge this entry into your user settings, replacing all four paths.

```json
{
  "agent_servers": {
    "hexagon": {
      "type": "custom",
      "command": "/absolute/node",
      "args": ["/absolute/acp.mjs", "/private/check.mjs", "/private/history.db"]
    }
  }
}
```

In an isolated test project, create a thread for the custom agent. Send `check`, complete the review if required and verify the result. Restart the editor, focus the restored thread and send `status`. The [Linux desktop check](https://github.com/NexusFox88/Hexagon/actions/runs/52952705226) found both turns under the original ACP session ID. A fresh thread can look up the same assignment even when the editor does not restore the previous conversation. Verify that only one report exists.

The adapter accepts `status`, `check` and `help`. It does not offer general coding, launch client-provided MCP servers or grant permissions from chat. Remove the custom server entry to disconnect Zed. Keep the private history and receipt files until all pending work is reconciled.
