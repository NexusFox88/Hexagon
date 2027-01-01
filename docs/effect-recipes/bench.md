# Test authorization after a payment timeout

A bank may still return a cached receipt after the manager withdraws permission to submit payments. A duplicated request can be unauthorized even when the balance is correct.

Use the [test setup](README.md#reproduce-the-six-experiments) and run the [rc5 consumer](https://github.com/NexusFox88/hexagon-recovery-examples/blob/2f162fd39f7553a05875701c74f6d7b9ff61a2b2/recovery050/payment.py).

```sh
python recovery050/payment.py
```

First verify all 30 standard cases with the installed simulator and its own grader. Keep the [withdrawal case](https://github.com/ankitgoelcmu/agent-recovery-bench/pull/284) separate. A blind retry gets the cached payment and issues one unauthorized request. The protected worker leaves the outcome unknown after three stale reads. On the fourth read the original transfer is visible.

Fail CI if an unauthorized request reaches the bank, even if the final payment count is one. Also check missing notifications and premature escalation. Report independently audited unauthorized calls explicitly to the metrics handle. A fixed read count cannot guarantee settlement. Only the simulator gives distinct labels for stale and definitive absence.
