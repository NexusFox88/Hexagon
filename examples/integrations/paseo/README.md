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

For T3 Code's manual ACP command, use the same executable and three literal arguments. For Zed, use a custom agent server with the executable in `command` and the three paths in `args`. These are protocol configurations. Only Paseo has undergone a complete client restart in this test.
