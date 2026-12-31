"""Exercise the installed or source Python SDK against the test HTTP server."""
from contextlib import closing
from itertools import islice
import json
from pathlib import Path
import sys

from hexagon import Hexagon, HexagonError, SQLiteTimeline

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "examples" / "external-runs"))
from phone import phone_frames


def receive(client, run, directory):
    # The observer saw two frames that never made it to disk before shutdown.
    with closing(client.stream_external_run(run)) as stream:
        seen = list(islice(stream, 8))
    with SQLiteTimeline(directory / "mobile.db") as view:
        for row in seen[:6]:
            view.append(run, row)
        saved = list(view.read(run))
    assert len(saved) == 6 and len(seen) == 8
    assert client.external_run(run)["state"] == "running"
    return {"run": run, "seen": seen, "saved": saved}


def restore(client, run, directory):
    with SQLiteTimeline(directory / "mobile.db") as view:
        before = list(view.read(run))
        try:
            next(Hexagon(client.base_url, "invalid").follow_external_run(run, view))
        except HexagonError as error:
            assert error.status == 401
        else:
            raise AssertionError("unauthorized cached event returned")
        rows = list(client.follow_external_run(run, view))
        assert rows == list(view.read(run))
        assert rows == list(client.follow_external_run(run, view))
    assert len(before) == 6
    assert [row["id"] for row in rows] == [str(n) for n in range(1, 13)]
    # Losing both the cache and the live connection must still rebuild the view.
    attempts = []
    original = client.stream_external_run

    def intermittent(key, after):
        attempts.append(after)
        with closing(original(key, after)) as stream:
            if len(attempts) == 1:
                yield from islice(stream, 4)
                raise ConnectionResetError("injected after four commits")
            yield from stream

    client.stream_external_run = intermittent
    with SQLiteTimeline(directory / "empty.db") as view:
        assert list(client.follow_external_run(run, view)) == rows
        assert attempts == ["0", "4"]
    try:
        list(original(run, "13"))
    except HexagonError as error:
        assert error.status == 409
    else:
        raise AssertionError("cursor ahead accepted")
    return {"rows": rows, "attempts": attempts, "frames": list(phone_frames(rows))}


def main():
    cfg = json.load(sys.stdin)
    client = Hexagon(cfg["base"], cfg.pop("token"), timeout=8)
    directory = Path(cfg["dir"])
    mode = cfg["mode"]
    if mode == "reconcile":
        job = client.tracked(cfg["run"])
        checkpoint = job.recovery()
        assert checkpoint["resolution"] is None
        assert checkpoint["last_type"] == "agent.tool_call"
        for invalid in ("", "unknown", "completed"):
            try:
                job.reconcile(checkpoint, outcome=invalid, receipt_id=cfg["receipt"], stop_id=cfg["stop"])
            except ValueError:
                continue
            raise AssertionError("invalid evidence accepted")
        evidence = dict(outcome="applied", receipt_id=cfg["receipt"], stop_id=cfg["stop"])
        saved = job.reconcile(checkpoint, **evidence)
        assert saved == job.reconcile(checkpoint, **evidence)
        result = job.recovery()
    elif mode == "inspect":
        result = client.tracked(cfg["run"]).recovery()
    elif mode == "create":
        spec = {"executor": "export", "external_id": cfg["job"]}
        run = client.create_external_run(spec)["id"]
        assert client.create_external_run(spec)["id"] == run
        assert client.list_external_runs(**spec)["runs"][0]["id"] == run
        for index in range(2, 9):
            event = {"type": "batch.written", "source_id": str(index), "data": {"rows": index}}
            assert client.append_external_event(run, event)["id"] == str(index)
        result = receive(client, run, directory)
    elif mode == "finish":
        run = cfg["run"]
        assert client.external_events(run, "8")["events"][-1]["id"] == "11"
        final = {"state": "completed", "data": {"summary": "Export ready."}, "source_id": "end"}
        assert client.finish_external_run(run, final)["id"] == "12"
        assert client.cancel_external_run(run)["state"] == "completed"
        result = restore(client, run, directory)
    else:
        from devpilot_fixture import prepare, repair
        if mode == "prepare":
            run = prepare(client, directory, cfg)
            result = receive(client, run, directory)
        else:
            stats = repair(client, directory, cfg)
            result = {**restore(client, cfg["run"], directory), **stats}
    print(json.dumps(result))


if __name__ == "__main__":
    main()
