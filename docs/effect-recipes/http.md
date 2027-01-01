# Recover an HTTP order after the response disappears

A socket closes after the service commits the order. A transport error tells you what happened to the connection. You still need evidence from the shop.

Follow the [test setup](README.md#reproduce-the-six-experiments). Run [the loopback shop](https://github.com/NexusFox88/hexagon-recovery-examples/blob/b9aaa5d3d9febea288329054cb9831b6ddf836d3/recovery050/orders.py) and inspect the two lines beginning with `lost HTTP reply`.

```sh
python recovery050/orders.py
```

The service writes the grant identity, final decision and order ID in the same SQLite row. It then closes the connection without responding. The original exception reaches LangGraph's retry policy. On reentry, effect reads that row by generation and checks the order inputs. Expect two orders in the control and one protected order with the original ID.

For a remote shop, store an immutable mapping before dispatch and use a destination-enforced request identity. A queue may still be working after the HTTP client exits. A read that returns nothing cannot establish a final refusal. Keep the operation active until the service can prove completion or non-delivery.
