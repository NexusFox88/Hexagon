"""Opt-in business fixture. Only run the exact upstream test file reviewed here."""
from contextlib import closing
from dataclasses import replace
import hashlib
import json
from pathlib import Path
import sqlite3
import sys
import types

FIXTURE_SHA256 = "4429fce17bf681c6e47ab6bbe49c5d61b6f699ee6d5fe01ece2a812a27355ea3"


def fixture_module(cfg):
    path = Path(cfg["fixture"]) / "fixture_repo.py"
    source = path.read_bytes()
    if hashlib.sha256(source).hexdigest() != FIXTURE_SHA256:
        raise ValueError("Unexpected DevPilot fixture revision")
    module = types.ModuleType("fixture_repo")
    sys.modules[module.__name__] = module
    module.__file__ = str(path)
    exec(compile(source, str(path), "exec"), module.__dict__)
    return module


def emit(client, run, number, kind, summary, **fields):
    event = {"type": kind, "source_id": f"step-{number}", "expected_after": str(number - 1),
             "data": {"summary": summary, **fields}}
    assert client.append_external_event(run, event)["id"] == str(number)
    return event


def identity(module, checkout, run, argv):
    base = module.git(checkout, "rev-parse", "HEAD").strip()
    patch = module.git(checkout, "diff", "--binary", "HEAD")
    contract = json.dumps([run, base, patch, list(argv)], separators=(",", ":"))
    return hashlib.sha256(contract.encode()).hexdigest()


def prepare(client, root, cfg):
    module = fixture_module(cfg)
    original = module.make_fixture(root / "shop")
    base = module.git(original.path, "rev-parse", "HEAD").strip()
    original.file_to_change.write_bytes(original.file_to_change.read_bytes() + b"\n# Uncommitted user edit\n")
    checkout = root / "repair"
    module.git(original.path, "worktree", "add", "--detach", str(checkout), base)
    fixture = replace(original, path=checkout)
    spec = {"executor": "repair-service", "external_id": cfg["job"], "workspace_ref": "shop"}
    run = client.create_external_run(spec)["id"]
    assert client.create_external_run(spec)["id"] == run
    emit(client, run, 2, "workspace.ready", "Isolated the shop checkout.", base=base)
    emit(client, run, 3, "check.started", "Checking delivery fees on the unmodified revision.")
    baseline = module.run_tests(fixture)
    assert baseline.returncode == 1 and fixture.failing_test in baseline.stdout
    assert "1 failed, 2 passed" in baseline.stdout
    emit(client, run, 4, "check.failed", "The INR 500 order still pays a fee.", test=fixture.failing_test)
    stale = identity(module, checkout, run, fixture.test_command)
    module.apply_fix(fixture)
    current = identity(module, checkout, run, fixture.test_command)
    assert stale != current
    emit(client, run, 5, "patch.proposed", "Include the threshold in free delivery.", revision=current)
    emit(client, run, 6, "approval.invalidated", "The previous approval predates this change.")
    emit(client, run, 7, "approval.requested", "Run the tests against this patch?", argv=fixture.test_command)
    # Deterministic test decision. No repository commit, push or user authorization.
    emit(client, run, 8, "approval.recorded", "Approved this revision for tests only.", revision=current)
    return run


def run_once(root, run, action, approved, callback):
    """Test double for a laptop's durable action boundary. Never repeat an unknown action."""
    with closing(sqlite3.connect(root / "actions.db")) as db:
        with db:
            db.execute("CREATE TABLE IF NOT EXISTS actions (run TEXT, action TEXT, approval TEXT, "
                       "receipt TEXT, PRIMARY KEY(run,action))")
            created = db.execute("INSERT OR IGNORE INTO actions VALUES(?,?,?,NULL)",
                                 (run, action, approved)).rowcount
            if not created:
                revision, receipt = db.execute("SELECT approval,receipt FROM actions WHERE run=? AND action=?",
                                               (run, action)).fetchone()
                if revision != approved or receipt is None:
                    raise RuntimeError("reconciliation required")
                return json.loads(receipt)
        receipt = callback()
        with db:
            db.execute("UPDATE actions SET receipt=? WHERE run=? AND action=?",
                       (json.dumps(receipt), run, action))
        return receipt


def repair(client, root, cfg):
    module = fixture_module(cfg)
    run = cfg["run"]
    checkout = root / "repair"
    fixture = module.FixtureRepo(checkout, module.TEST_COMMAND, module.FAILING_TEST, module.INTENDED_FIX)
    decision = client.external_events(run, "7")["events"][0]
    assert decision["type"] == "approval.recorded"
    approved = decision["data"]["revision"]
    assert identity(module, checkout, run, ("other",)) != approved
    assert identity(module, checkout, run, fixture.test_command) == approved
    emit(client, run, 9, "check.started", "Running the approved tests.", revision=approved)
    calls = []

    def tests():
        calls.append(1)
        result = module.run_tests(fixture)
        assert result.returncode == 0 and "3 passed" in result.stdout
        return {"passed": 3, "exit_code": result.returncode, "revision": approved}

    # Drop the first reply. Reopen the database to reconcile the same action.
    run_once(root, run, "verify", approved, tests)
    receipt = run_once(root, run, "verify", approved, tests)
    assert calls == [1]
    event = emit(client, run, 10, "check.passed", "All three delivery tests passed.", **receipt)
    assert client.append_external_event(run, event)["id"] == "10"
    # A crash between dispatch and receipt must block an unverified repeat.
    for attempt in range(2):
        try:
            run_once(root, run, "unknown", approved, lambda: sys.exit(1))
        except SystemExit:
            assert attempt == 0
        except RuntimeError as error:
            assert attempt == 1 and str(error) == "reconciliation required"
        else:
            raise AssertionError("unknown operation was repeated")
    shop = root / "shop"
    assert module.git(shop, "rev-parse", "HEAD") == module.git(checkout, "rev-parse", "HEAD")
    assert (shop / module.INTENDED_FIX.file).read_bytes() == (
        module._REPO_FILES[module.INTENDED_FIX.file].encode() + b"\n# Uncommitted user edit\n")
    patch = module.git(checkout, "diff", "--binary", "HEAD")
    assert module.INTENDED_FIX.new in patch
    (root / "review.patch").write_text(patch)
    module.git(shop, "worktree", "remove", "--force", str(checkout))
    emit(client, run, 11, "review.ready", "Patch ready for review. Original files untouched.")
    finish = {"source_id": "result", "expected_after": "11", "state": "completed",
              "data": {"summary": "Free delivery starts at INR 500. All three tests passed."}}
    assert client.finish_external_run(run, finish)["id"] == "12"
    assert client.finish_external_run(run, finish)["id"] == "12"
    return {"verification_calls": len(calls), "receipt": receipt}
