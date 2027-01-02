"""Wall clock, including the final drain. Run on an idle machine."""

from statistics import median
from time import sleep, perf_counter
from hexagon import Observer
from opentelemetry.sdk.trace import TracerProvider
from hexagon import Hexagon


def measure(enabled, count, pause):
    events = [{"type": "progress"}] * count
    observer = Observer(lambda _: None, capacity=count) if enabled else None
    start = perf_counter()
    for event in events:
        if observer:
            observer(event)
        if pause:
            sleep(pause)
    if observer:
        assert observer.close(5) and observer.stats["delivered"] == count
    return perf_counter() - start


for count, delay in [(400, 0.001), (20000, 0)]:
    runs = [
        (measure(False, count, delay), measure(True, count, delay)) for _ in range(5)
    ]
    plain, observed = map(median, zip(*runs))
    print(
        count,
        delay,
        "seconds baseline, observed, delta us/event",
        round(plain, 5),
        round(observed, 5),
        round(1e6 * (observed - plain) / count, 3),
        "drops 0",
    )
with TracerProvider().get_tracer("store").start_as_current_span("hidden") as span:
    context = span.get_span_context()
    wire = dict(
        traceId=f"{context.trace_id:032x}",
        spanId=f"{context.span_id:016x}",
        name="hidden",
    )
    trace = dict(resourceSpans=[dict(scopeSpans=[dict(spans=[wire])])])
local = Hexagon.embedded(":memory:")
job = local.track("store", "order")
job.import_otlp(trace)
job.import_otlp(trace)
assert len(job.replay()) == 1 and "hidden" not in str(job.export())
local.close()
print("OTLP span deduplicated")
