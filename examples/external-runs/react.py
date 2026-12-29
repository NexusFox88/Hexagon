"""Attach a ReAct worker with an async event iterator to a durable run."""

from hexagon import Hexagon


async def record(job_id, stream):
    run = Hexagon.local().track("react", job_id)
    # The source must raise on an unknown outcome. No text or arguments are sent.
    await run.capture_async(stream)
    return run.id
