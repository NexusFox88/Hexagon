"""Project a backend timeline onto a phone UI that only reads SSE data lines."""
import json


def phone_frames(events):
    """Call from a trusted backend after authorizing the user's run.

    Start with an empty UI. The caller can use follow_external_run to replay
    committed rows once per new view. A transport error must not emit [DONE].
    """
    for row in events:
        kind = row["type"]
        # Only the application-approved summary is visible on the phone.
        content = row["data"].get("summary") or kind
        if kind == "run.completed":
            frame = {"type": "done", "content": content}
        elif kind in ("run.failed", "run.cancelled"):
            frame = {"type": "error", "content": content}
        else:
            frame = {"type": "phase_result", "phase": kind, "content": content}
        frame.update(id=row["id"], event=kind)
        yield "data: " + json.dumps(frame, separators=(",", ":")) + "\n\n"
        if kind in ("run.completed", "run.failed", "run.cancelled"):
            yield "data: [DONE]\n\n"
            return
    raise ConnectionError("Incomplete timeline")
