# Recover an HTTP order after the response disappears

A socket closes after the service commits the order. A transport error tells you what happened to the connection. You still need evidence from the shop.

Follow the [test setup](README.md#reproduce-the-six-experiments). Run [the loopback shop](https://github.com/NexusFox88/hexagon-recovery-examples/blob/2f162fd39f7553a05875701c74f6d7b9ff61a2b2/recovery050/orders.py) and inspect the two lines beginning with `lost HTTP reply`.

```sh
python recovery050/orders.py
```

The service writes the grant identity, final decision and order ID in the same SQLite row. It then closes the connection without responding. The original exception reaches LangGraph's retry policy. On reentry, effect reads that row by generation and checks the order inputs. Expect two orders in the control and one protected order with the original ID.

For a remote shop, store an immutable mapping before dispatch and use a destination-enforced request identity. A queue may still be working after the HTTP client exits. A read that returns nothing cannot establish a final refusal. Keep the operation active until the service can prove completion or non-delivery.

## What if the orders table is empty?

Before setting up a plane, run this from the pinned examples checkout. It uses only the Python standard library.

```sh
python -I recovery050/test_late_order.py
```

Request A is in the shop's queue. Retry on an empty lookup and A can still create a second order. In the protected case the original writer and cancellation both inspect the queue entry under the same write lock. Whichever commits first records the final decision. If A won, return its order number. If cancellation won, a separately approved B can go ahead. Let A wake up after B has committed and check that only B exists.

With the test plane running, try the same two outcomes after a worker exits.

```sh
python recovery050/late_order.py
```

Both runs start with three misses. Only the shop's durable decision makes the next action safe. If a remote service merely acknowledges a cancellation request, keep waiting or escalate.
