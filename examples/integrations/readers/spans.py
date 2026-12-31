"""Export one sanitized operation summary to an operator-provided OTel tracer."""
from langwatch.attributes import AttributeKey


def export(tracer, projection):
    attrs = {
        AttributeKey.LangWatchSessionId: projection["session"],
        AttributeKey.LangWatchThreadId: projection["session"],
        "hexagon.run": projection["run"],
        "hexagon.unconfirmed": projection["unconfirmed"],
    }
    for field in ("parent", "pullRequest"):
        if projection.get(field):
            attrs["hexagon." + field] = projection[field]
    with tracer.start_as_current_span("operation.summary", attributes=attrs) as span:
        for call in projection["calls"]:
            if call["receipt"]:
                span.add_event("tool.confirmed", {"hexagon.call": call["id"], "tool.name": call["tool"]})
