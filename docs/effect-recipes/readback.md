# Reconcile a comment after a worker exits

[Growovo's incident trace](https://github.com/roy-tong/Growovo/issues/95#issuecomment-7652997293) records a lost response, a restart and a readback. The [offline replay](https://github.com/NexusFox88/hexagon-recovery-examples/blob/b9aaa5d3d9febea288329054cb9831b6ddf836d3/recovery050/readback.py) uses the project's claim ledger with synthetic text and no GitHub writer.

After the [test setup](README.md#reproduce-the-six-experiments), run the fixture with the pinned Growovo checkout.

```sh
PYTHONPATH="$PWD/grow" python recovery050/readback.py
```

The child acquires a claim and exits at dispatch. A second local claim is refused. Check the target, author, normalized content and time window against the original binding. One matching record in this fixture recovers the original ID. An empty result, two candidates, three identity mismatches and two out-of-window timestamps stay unresolved. A different approved message can acquire its own claim.

In production, require complete authorized reads and proof of finality. Two independent senders can produce identical text. Prefer a provider-issued operation identity. If attribution is uncertain, preserve the unresolved claim and request a decision.
