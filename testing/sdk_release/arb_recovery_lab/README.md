# Agent Recovery Bench racing shop

[Agent Recovery Bench](https://github.com/ankitgoelcmu/agent-recovery-bench/tree/91ea449e9465872464ca64ef28d31a490c171142/arb_recovery_lab/examples)
provides the two unchanged synthetic SQLite fixtures in this directory,
`refund_tool.py` and `refund_tool_racing.py`. They are distributed under the
[Apache License 2.0](../../../LICENSE). The hashes in [test_t07.py](../test_t07.py)
pin both files to that revision. Keep the original race when updating them.

[Hexagon's T07 check](../t07.py) uses the racing writer. The negative control
makes both writers observe the empty ledger before either inserts. Each
credits 500 cents. This confirms the fixture itself allows a duplicate.
