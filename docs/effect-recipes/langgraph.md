# Return the first order ID after a LangGraph restart

The graph checkpoint says the tool is pending. The shop already has the order. The [Agent Failure Lab restart test](https://github.com/NexusFox88/hexagon-recovery-examples/issues/1) shows why counting database rows alone misses a broken tool reply.

Use the [test setup](README.md#reproduce-the-six-experiments) and run the [order graph](https://github.com/NexusFox88/hexagon-recovery-examples/blob/b9aaa5d3d9febea288329054cb9831b6ddf836d3/recovery050/orders.py).

```sh
python recovery050/orders.py
```

The Lab exits the first process after the tool returns. The parent observes the shop directly and starts a fresh worker with the SQLite checkpoint. The tool reopens the saved job ID and uses the same approval. The new process needs access to the original receipt store.

Check the two lines beginning with `worker exit`. The bare tool creates two orders and returns the second ID. The protected tool returns the first UUID on call-1 and leaves one row. The test checks the ToolMessage status and ID as well as the receipt.

When adapting this to a multi-order graph, persist the approval ID before calling the tool. A second approved purchase of the same item needs a new operation. Keep the shop receipt private.
