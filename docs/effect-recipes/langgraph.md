# Return the first order ID after a LangGraph restart

The graph checkpoint says the tool is pending. The shop already has the order. The [Agent Failure Lab restart test](https://github.com/NexusFox88/hexagon-recovery-examples/issues/1) shows why counting database rows alone misses a broken tool reply.

Use the [test setup](README.md#reproduce-the-six-experiments) and run the [order graph](https://github.com/NexusFox88/hexagon-recovery-examples/blob/2f162fd39f7553a05875701c74f6d7b9ff61a2b2/recovery050/orders.py).

```sh
python recovery050/orders.py
```

The Lab exits the first process after the tool returns. The parent observes the shop directly and starts a fresh worker with the SQLite checkpoint. The tool reopens the saved job ID and uses the same approval. The new process needs access to the original receipt store.

Check the two lines beginning with `worker exit`. The bare tool creates two orders and returns the second ID. The protected tool returns the first UUID on call-1 and leaves one row. The test checks the ToolMessage status and ID as well as the receipt.

When adapting this to a multi-order graph, persist the approval ID before calling the tool. A second approved purchase of the same item needs a new operation. Keep the shop receipt private.

## Recover the refund reply

The shop refunded $25. The worker stopped before LangGraph saved the tool result. What should the agent tell the customer?

In the [example workflow](README.md#try-a-failure-before-connecting-your-app), choose `payment` and expand **Lab and Recusal**. All three paths leave one refund in the shop. Check what the agent hears when it resumes.

| On restart | Insert attempts | Tool reply |
| --- | ---: | --- |
| Retry the insert | 2 | Duplicate key error |
| Look up the order and amount | 1 | Already refunded |
| Read the result stored with the original approval | 1 | `done` on the original tool call |

[Agent Failure Lab](https://github.com/Nandish3010/agent-failure-lab/tree/6b82599cc35e9d59561669b2bbc781ae801c6988/reproductions/hexagon_refund) covers the first two cases. If the caller only needs to check that a refund exists, the second approach may be enough.

The [SDK example](https://github.com/NexusFox88/hexagon-recovery-examples/blob/ebd8b22ce6657824562fa20ad8f9a91757ea5195/recovery050/lab_refund.py) withdraws write permission before restart. The new worker can still read the matching receipt. The fixture always returns `done` on success. In your shop, save the actual reply and its approval binding in the same transaction as the refund. If you cannot match that receipt, keep the result unresolved.
