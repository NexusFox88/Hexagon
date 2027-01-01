# Resume a build stream across two version logs

In [Harbour #39](https://github.com/mughr4m/harbour/issues/39), each version starts numbering its own lines at one. A reader at line two could miss every line of the next two-line build.

Use the [test setup](README.md#reproduce-the-six-experiments). The [relay](https://github.com/NexusFox88/hexagon-recovery-examples/blob/b9aaa5d3d9febea288329054cb9831b6ddf836d3/recovery050/harbour.py) runs a [Go test overlay](https://github.com/NexusFox88/hexagon-recovery-examples/blob/b9aaa5d3d9febea288329054cb9831b6ddf836d3/recovery050/versions_test.go) against the pinned checkout.

```sh
python recovery050/harbour.py harbour
```

Assign stable source keys using the version identity and local line number. Append only a safe projection. Save the run event ID with the reader's materialized row in one transaction. Resume using `job.replay(saved_id)`. Give each audience its own cursor and reauthorize it before reading.

The relay exits after append two and reopens both files. Four unique events must survive. A second reader gets the remaining three while the first reader holds its original snapshot. This path needs no business write grant. To preserve the exact interleaving of simultaneous builds, allocate sequence numbers at the live producer. Closed files alone cannot tell you that order.
