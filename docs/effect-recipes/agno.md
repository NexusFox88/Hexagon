# Keep one charge across Agno model retries

The tool succeeded. The next model call returned HTTP 500. In [Agno #10366](https://github.com/agno-agi/agno/issues/10366), a retry starts the run again.

Use the [test setup](README.md#reproduce-the-six-experiments) and a separate environment for the [scripted invoice](https://github.com/NexusFox88/hexagon-recovery-examples/blob/2f162fd39f7553a05875701c74f6d7b9ff61a2b2/recovery050/invoice_retry.py).

```sh
python -m pip install agno==3.3.7 openai==3.16.2 hexagon-agent-sdk==0.5.0
python recovery050/invoice_retry.py
```

Repeat with Agno 3.0.10. The local HTTP model assigns a different tool call ID on each attempt. Its own HTTP client retries are disabled. Test both a successful final model call and an exhausted retry budget.

For one approval, expect three calls to the tool, one entry into the protected writer and two recovered replies. The unguarded control makes three charges. The final agent may still fail after a successful payment. Reconcile the payment before interpreting the agent failure. A new authorization for the same amount must create a separate charge.

## Lose the response or cancel the caller

Run these in the same environment. The examples use a loopback bank and scripted model responses.

```sh
python recovery050/agno_disconnect.py
python recovery050/agno_cancel.py
```

When the bank drops its response, the model can end the turn with the payment still unresolved. Read the invoice before deciding what to show the customer.

In the cancellation case both agents have retries disabled. The first caller leaves while a synchronous writer is still waiting. A second agent opens the same invoice with a fresh tool call ID. The control makes two payments. The protected path must make one POST and return the original receipt. Reopening the invoice is a host decision here.
