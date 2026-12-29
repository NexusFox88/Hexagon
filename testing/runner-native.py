"""Exercise an outbound runner against a live control plane on this OS."""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import uuid
import xml.etree.ElementTree as ElementTree

from devpilot_fixture import fixture_module
from hexagon import Hexagon, HexagonError, SQLiteTimeline
from hexagon.runner import Runner, ledger


def expect_error(fn, code):
    try:
        fn()
    except HexagonError as error:
        assert error.code == code, error.code
        return
    raise AssertionError("operation unexpectedly succeeded")


def alive(pid):
    if os.name == "nt":
        lib = ctypes.WinDLL("kernel32", use_last_error=True)
        lib.OpenProcess.restype = ctypes.c_void_p
        handle = lib.OpenProcess(0x100000, False, pid)
        if not handle:
            assert ctypes.get_last_error() == 87
            return False
        try:
            return lib.WaitForSingleObject(ctypes.c_void_p(handle), 0) != 0
        finally:
            lib.CloseHandle(ctypes.c_void_p(handle))
    try:
        os.kill(pid, 0)
        if sys.platform.startswith("linux"):
            return (Path("/proc") / str(pid) / "stat").read_text().split()[2] != "Z"
        return True
    except (FileNotFoundError, ProcessLookupError):
        return False


def wait_until(fn, timeout=12):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if fn():
            return
        time.sleep(.05)
    raise TimeoutError("runner did not reach expected state")


def exercise(root, auth):
    module = fixture_module({"fixture": os.environ["HEXAGON_DEVPILOT_FIXTURE"]})
    client = Hexagon(auth["base"], auth["token"], timeout=10)
    job = client.track("customer-export", str(uuid.uuid4()))
    job.capture(lambda: [{"type":"token", "text":"private"},{"type":"tool_call","arguments":"private"}])
    expect_error(lambda: job.capture(lambda: (_ for _ in ()).throw(AssertionError("called twice"))), "event_source_conflict")
    job.finish()
    assert [r["type"] for r in client.tracked(job.id).page()["events"]] == ["run.started","agent.claimed","agent.tool_call","run.completed"]
    assert "private" not in str(list(job.watch(root/"export.db")))
    print("PASS installed Python producer claim, default projection and durable follow", flush=True)
    fixture = module.make_fixture(root / "shop")
    baseline = module.run_tests(fixture)
    assert baseline.returncode == 1 and "1 failed, 2 passed" in baseline.stdout
    assert fixture.failing_test in baseline.stdout
    original = fixture.file_to_change.read_bytes()
    module.apply_fix(fixture)
    patch = root / "review.patch"
    patch.write_bytes(module.git(fixture.path, "diff", "--binary", "HEAD").encode())
    dirty = original + b"\n# Preserve this uncommitted edit.\n"
    fixture.file_to_change.write_bytes(dirty)

    python = str(Path(sys.executable).resolve())
    state = root / "state"
    count = root / "calls"
    marker = root / "pids"
    script = ("import os,sys,time,subprocess,pathlib\n"
              "p=subprocess.Popen([sys.executable,'-c','import time;time.sleep(90)'])\n"
              "pathlib.Path(sys.argv[1]).write_text(str(os.getpid())+' '+str(p.pid))\n"
              "time.sleep(90)")
    report = root / "junit.xml"
    tasks = {
        "verify": {"argv": [python, "-m", "pytest", "-q", "--junitxml", str(report)], "patch_file": str(patch)},
        "count": {"argv": [python, "-c", "import sys;open(sys.argv[1],'ab').write(b'1')", str(count)]},
        "tree": {"argv": [python, "-c", script, str(marker)]},
    }
    config = {"workspace_ref": "shop", "root": str(fixture.path), "tasks": tasks}
    config_path = root / "trusted.json"
    config_path.write_text(json.dumps(config))
    command = [python, "-m", "hexagon.runner", "--state", str(state)]
    pairing = [*command, "pair", "--config", str(config_path), "--server", auth["base"], "--allow-workspace", "shop"]
    proc = subprocess.run(pairing, input=auth["invite"] + "\n", text=True,
                          capture_output=True, timeout=15)
    if proc.returncode:
        raise AssertionError(proc.stderr)
    runner_id = str(uuid.UUID(proc.stdout.strip()))
    assert subprocess.run([*command[:4], str(root / "replay"), *pairing[5:]],
                          input=auth["invite"] + "\n", text=True, capture_output=True, timeout=10).returncode != 0
    assert client.list_runners()["runners"][0]["id"] == runner_id

    def new_run():
        return client.create_external_run({"executor": "integration", "workspace_ref": "shop",
                                           "external_id": str(uuid.uuid4())})["id"]

    def dispatch(run, action, task):
        return client.dispatch_action(run, runner_id=runner_id, action_id=action, task=task)

    def current(run):
        return client.runner_actions(run)["actions"][-1]

    def tick():
        with ledger(state) as db:
            return Runner(db, state).tick()

    run = new_run()
    dispatch(run, "check", "verify")
    assert tick() == "review"
    old = current(run)["proposal"]["revision"]
    client.decide_action(run, "check", {"decision": "approve", "revision": old})
    patch.write_bytes(patch.read_bytes() + b"\n")
    assert tick() == "review"
    latest = current(run)["proposal"]
    assert latest["revision"] != old
    assert latest["patch"] == hashlib.sha256(patch.read_bytes()).hexdigest()
    expect_error(lambda: client.decide_action(run, "check", {"decision": "approve", "revision": old}),
                 "stale_approval")
    client.decide_action(run, "check", {"decision": "approve", "revision": latest["revision"]})
    observer = client.stream_external_run(run)
    first = next(observer)
    observer.close()
    with SQLiteTimeline(root / "observer.db") as store:
        store.append(run, first)
    assert tick() == "recorded"
    receipt = current(run)["receipt"]
    assert receipt["state"] == "succeeded" and receipt["exit_code"] == 0, receipt
    suite = ElementTree.parse(report).getroot().find("testsuite")
    assert [suite.get(k) for k in ("tests", "failures", "skipped", "errors")] == ["3", "0", "0", "0"]
    assert fixture.file_to_change.read_bytes() == dirty and not list(state.glob("work-*"))
    client.finish_external_run(run, {"source_id": "end", "state": "completed", "data": {}})
    with SQLiteTimeline(root / "observer.db") as store:
        rows = list(client.follow_external_run(run, store))
    assert [e["id"] for e in rows] == [str(i + 1) for i in range(len(rows))]
    assert [e["type"] for e in rows].count("runner.succeeded") == 1
    print("PASS DevPilot INR 500, dirty tree preserved, changed patch invalidated, pytest 3/3,",
          len(rows), "events recovered", flush=True)

    lost = new_run()
    dispatch(lost, "write", "count")
    with ledger(state) as db:
        worker = Runner(db, state)
        send = worker.contact

        def disconnect(op, **fields):
            if op == "receipt":
                raise ConnectionResetError("lost receipt")
            return send(op, **fields)

        worker.contact = disconnect
        try:
            worker.tick()
        except ConnectionResetError:
            pass
        else:
            raise AssertionError("lost receipt not exercised")
    assert current(lost)["state"] == "running"
    assert tick() == "recorded"
    assert dispatch(lost, "write", "count")["state"] == "succeeded"
    assert tick() == "idle" and count.read_bytes() == b"1"
    expect_error(lambda: dispatch(lost, "write", "tree"), "action_id_conflict")
    client.finish_external_run(lost, {"state": "completed", "source_id": "end", "data": {}})
    print("PASS one real write across a lost receipt, DB reopen and duplicate dispatch", flush=True)

    crash = new_run()
    dispatch(crash, "crash", "count")
    with ledger(state) as db:
        worker = Runner(db, state)
        item = worker.contact("poll")["action"]
        key = {k: item[k] for k in ("run_id", "action_id", "lease_id")}
        assert worker.contact("begin", proposal=None, **key)["op"] == "execute"
    assert tick() == "blocked" and current(crash)["state"] == "uncertain"
    expect_error(lambda: dispatch(crash, "second", "count"), "runner_or_run_busy")
    assert count.read_bytes() == b"1"
    client.decide_action(crash, "crash", {"decision": "abandon", "verified_stopped": True,
                                           "evidence": "fixture-before-launch"})
    assert client.external_run(crash)["state"] == "failed"
    print("PASS lost begin response fenced, no automatic retry", flush=True)

    # A native process exits after a real effect but before recording the result.
    killed = new_run()
    dispatch(killed, "worker-exit", "count")
    crash_worker = """
import os, sys
import hexagon.runner as r
execute = r.execute
def interrupt(*args):
    assert execute(*args)["state"] == "succeeded"
    os._exit(77)
r.execute = interrupt
with r.ledger(sys.argv[1]) as db:
    r.Runner(db, sys.argv[1]).tick()
"""
    assert subprocess.run([python, "-c", crash_worker, str(state)], timeout=15).returncode == 77
    assert count.read_bytes() == b"11" and tick() == "blocked"
    entries = subprocess.check_output([*command, "inspect"], text=True).splitlines()
    assert any(json.loads(row)["run_id"] == killed and json.loads(row)["receipt"] is None for row in entries)
    assert current(killed)["state"] == "uncertain" and count.read_bytes() == b"11"
    client.decide_action(killed, "worker-exit", {"decision": "abandon", "verified_stopped": True,
                                                "evidence": "verified-marker-and-exit"})
    print("PASS process exit after effect before receipt, unresolved intent preserved", flush=True)

    # Swap the authorized directory for a link to a second checkout.
    denied = new_run()
    dispatch(denied, "escape", "count")
    saved = root / "authorized"
    outside = root / "outside"
    outside.mkdir()
    fixture.path.rename(saved)
    try:
        if os.name == "nt":
            subprocess.run(["cmd.exe", "/d", "/c", "mklink", "/J", str(fixture.path), str(outside)],
                           stdout=subprocess.DEVNULL, check=True)
        else:
            fixture.path.symlink_to(outside, target_is_directory=True)
        assert tick() == "rejected" and count.read_bytes() == b"11"
    finally:
        if os.name == "nt" and fixture.path.exists():
            fixture.path.rmdir()
        elif fixture.path.is_symlink():
            fixture.path.unlink()
        saved.rename(fixture.path)
    client.finish_external_run(denied, {"state": "failed", "source_id": "end", "data": {}})
    print("PASS junction or symlink replacement refused", flush=True)

    disconnected = new_run()
    dispatch(disconnected, "outage", "tree")
    with ledger(state) as db:
        worker = Runner(db, state)
        send_ping = worker.contact

        def lose_network(op, **fields):
            if marker.is_file() and op in ("heartbeat", "receipt"):
                raise ConnectionResetError("injected outage")
            return send_ping(op, **fields)

        worker.contact = lose_network
        try:
            worker.tick()
        except ConnectionResetError:
            pass
    assert tick() == "recorded"
    assert current(disconnected)["receipt"]["reason"] == "disconnected"
    assert not any(map(alive, map(int, marker.read_text().split())))
    marker.unlink()
    client.finish_external_run(disconnected, {"state": "failed", "source_id": "end", "data": {}})
    print("PASS network loss stopped work locally, receipt recovered on reconnection", flush=True)

    cancelled = new_run()
    dispatch(cancelled, "long", "tree")
    worker = subprocess.Popen([*command, "once"], stdout=subprocess.PIPE)
    try:
        wait_until(lambda: marker.exists() and len(marker.read_text().split()) == 2)
        pids = list(map(int, marker.read_text().split()))
        assert all(map(alive, pids))
        start = time.monotonic()
        assert client.cancel_external_run(cancelled)["state"] == "cancelling"
        wait_until(lambda: client.external_run(cancelled)["state"] == "cancelled")
        assert worker.wait(timeout=8) == 0 and not any(map(alive, pids))
        assert current(cancelled)["receipt"]["stopped"]
        print("PASS parent and child stopped and confirmed in", round(time.monotonic() - start, 3), "s", flush=True)
    finally:
        if worker.poll() is None:
            worker.terminate()
            worker.wait(10)
    assert client.revoke_runner(runner_id)["status"] == "revoked"
    expect_error(tick, "runner_unauthorized")
    print("PASS revoked device refused, platform", sys.platform, flush=True)
    from runner_delivery import verify_delivery
    verify_delivery(module, root / "delivery", client)


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as temp:
        exercise(Path(temp).resolve(), json.load(sys.stdin))
