"""Exercise delivery only against a disposable worktree and local bare remote."""
import json
from pathlib import Path
import sys
from uuid import uuid4

from hexagon import HexagonError
from hexagon.runner import Runner, ledger, pair


def prepare_shop(module, root):
    root.mkdir()
    fixture = module.make_fixture(root / "shop")
    repo = fixture.path
    remote = root / "remote.git"
    git = module.git
    git(repo, "config", "core.autocrlf", "false")
    git(repo, "init", "--bare", str(remote))
    git(repo, "remote", "add", "origin", str(remote))
    git(repo, "push", "origin", "main:main")
    original = fixture.file_to_change.read_bytes()
    module.apply_fix(fixture)
    fixed = git(repo, "diff", "--binary", "HEAD")
    fixture.file_to_change.write_bytes(original)
    patch = root / "current.patch"
    patch.write_bytes(fixed.encode())
    broken = fixed.replace("+    if order_total >= FREE_DELIVERY_FROM:", "+    if order_total > FREE_DELIVERY_FROM + 1:")
    assert broken != fixed
    python = str(Path(sys.executable).resolve())
    repair = root / "repair.py"
    repair.write_text(
        "from pathlib import Path\nimport json,sys\n"
        "data=json.loads(Path(sys.argv[2]).read_text())\n"
        "assert data['tests']['failed'] and 'test_order_at_500_ships_free' in data['output']\n"
        "patch=" + repr(fixed) + "\n"
        "if sys.argv[1]=='repeat': patch=data['diff'].replace('FROM + 1:', 'FROM + 2:').replace('FROM + 2:', 'FROM + '+str(data['attempt']+1)+':')\n"
        "Path(sys.argv[3]).write_bytes(patch.encode())\n", encoding="utf-8")
    tasks = {}
    for name in ("verify", "repeat", "skip"):
        argv = [python, "-m", "pytest", "-q", "--junitxml", "{report}"]
        if name == "skip":
            argv = [python, "-c", "import sys;open(sys.argv[1],'w').write('<testsuite><testcase><skipped/></testcase></testsuite>')", "{report}"]
        tasks[name] = {"argv": argv, "patch_file": str(patch),
                       "delivery": {"branch": "main", "remote": "origin", "allow_binary": name == "verify",
                                    "repair_argv": [python, str(repair), name]}}
    return fixture, remote, patch, fixed, broken, {"root": str(repo), "workspace_ref": "delivery-shop", "tasks": tasks}


def verify_delivery(module, root, owner):
    fixture, remote, patch, fixed, broken, config = prepare_shop(module, root)
    repo = fixture.path
    state = root / "device"
    invite = owner.invite_runner("delivery-shop")
    device = pair(state, owner.base_url, invite["code"], config, "delivery-shop")

    def tick():
        with ledger(state) as db:
            return Runner(db, state).tick()

    def latest(run):
        return owner.runner_actions(run)["actions"][-1]

    def begin(task, diff):
        patch.write_bytes(diff.encode())
        run = owner.create_external_run({"executor": "code-review", "external_id": str(uuid4()),
                                         "workspace_ref": "delivery-shop"})["id"]
        owner.dispatch_action(run, runner_id=device, task=task, action_id="first")
        assert tick() == "review"
        assert latest(run)["review"]["diff"] == diff
        return run

    def decide(run, choice="approve"):
        a = latest(run)
        assert a["state"] == "review"
        owner.decide_action(run, a["action_id"], {"decision": choice, "revision": a["proposal"]["revision"]})
        if choice == "approve":
            assert tick() == "recorded"
        return latest(run)

    def step(run, operation):
        a = latest(run)
        def submit():
            return owner.deliver_action(run, a["action_id"], operation=operation, revision=a["approval"])
        scheduled = submit()
        if operation == "keep":
            assert submit() == scheduled
        else:
            assert submit()["action_id"] == scheduled["action_id"]
            assert tick() == "recorded"
        return latest(run)

    def head(path=repo):
        return module.git(path, "rev-parse", "refs/heads/main").strip()

    first = head()
    run = begin("verify", fixed)
    decide(run, "reject")
    assert owner.external_run(run)["state"] == "cancelled" and head() == first
    run = begin("skip", fixed)
    assert decide(run)["receipt"]["reason"] == "no_tests"
    assert owner.external_run(run)["state"] == "failed"
    run = begin("verify", fixed)
    assert decide(run)["receipt"]["tests"]["total"] == 3
    step(run, "keep")
    assert head() == head(remote) == first
    print("PASS reject, skip gate, patch-only, no branch or remote changes", flush=True)

    asset = repo / "fixture.bin"
    asset.write_bytes(b"\x00\x01\x02")
    module.git(repo, "add", "fixture.bin")
    binary = module.git(repo, "diff", "--binary", "--cached", "HEAD")
    assert "GIT binary patch" in binary
    module.git(repo, "restore", "--staged", "fixture.bin")
    asset.unlink()
    from hexagon._runner_delivery import text_patch
    try:
        text_patch(binary.encode())
    except ValueError:
        pass
    else:
        raise AssertionError("binary transfer enabled without consent")
    run = begin("verify", fixed + "\n" + binary + "\n\n")
    assert decide(run)["receipt"]["tests"]["total"] == 3
    step(run, "keep")
    assert head() == first and not asset.exists()
    print("PASS binary review requires opt-in, applies only in a detached checkout", flush=True)

    run = begin("verify", fixed)
    decide(run)
    original = fixture.file_to_change.read_bytes()
    dirty = original + b"\n# User edit\n"
    fixture.file_to_change.write_bytes(dirty)
    assert step(run, "commit")["receipt"]["reason"] == "workspace_changed"
    assert head() == first and fixture.file_to_change.read_bytes() == dirty
    fixture.file_to_change.write_bytes(original)
    print("PASS dirty checkout stopped fast-forward, user bytes preserved", flush=True)

    run = begin("repeat", broken)
    for n in range(3):
        a = decide(run)
        assert a["attempt"] == n and a["receipt"]["reason"] == "test_failed"
        if n != 2:
            step(run, "repair")
            assert tick() == "review"
    assert owner.external_run(run)["state"] == "failed"
    assert sum(a["operation"] == "repair" for a in owner.runner_actions(run)["actions"]) == 2
    assert patch.read_bytes() == broken.encode()
    print("PASS two repairs exhausted, three failed checks, patch retained", flush=True)

    run = begin("verify", broken)
    before = decide(run)
    assert before["receipt"]["tests"]["failed"] >= 1
    step(run, "repair")
    assert tick() == "review" and latest(run)["review"]["diff"] == fixed
    try:
        owner.decide_action(run, latest(run)["action_id"], {"decision": "approve", "revision": before["approval"]})
    except HexagonError as error:
        assert error.code == "stale_approval"
    else:
        raise AssertionError("prior approval accepted for repaired patch")
    verified = decide(run)
    assert verified["receipt"]["tests"] == {"total": 3, "failed": 0, "skipped": 0}
    committed = step(run, "commit")
    assert committed["receipt"]["commit"] == head() != first and head(remote) == first
    assert module.git(repo, "rev-parse", "HEAD^").strip() == first
    assert step(run, "undo")["receipt"]["commit"] == head()
    assert fixture.file_to_change.read_bytes() == original and head(remote) == first
    assert module.git(repo, "status", "--porcelain") == ""
    print("PASS failure feedback, reviewed repair 3/3, local commit and history-preserving undo", flush=True)

    # Seed the independent push scenario with an aligned disposable remote.
    # Rebuild its branch from the current checkout, preserving the undo history.
    module.git(remote, "fetch", str(repo), "refs/heads/main:refs/heads/main")
    aligned = head()
    assert head(remote) == aligned
    run = begin("verify", fixed)
    decide(run)
    commit = step(run, "commit")["receipt"]["commit"]
    assert head() == commit and head(remote) == aligned
    # Lose connectivity after the real push, before its receipt reaches the server.
    parent = latest(run)
    request = {"operation": "push", "revision": parent["approval"]}
    pushed = owner.deliver_action(run, parent["action_id"], **request)
    with ledger(state) as db:
        worker = Runner(db, state)
        send = worker.contact

        def disconnect(op, **fields):
            if op == "receipt":
                raise ConnectionResetError("lost push acknowledgment")
            return send(op, **fields)

        worker.contact = disconnect
        try:
            worker.tick()
        except ConnectionResetError:
            pass
        else:
            raise AssertionError("missing push fault")
    assert head(remote) == commit and latest(run)["state"] == "running"
    assert owner.deliver_action(run, parent["action_id"], **request)["action_id"] == pushed["action_id"]
    # The second poll must use SQLite even with the remote temporarily unreachable.
    hidden = root / "unavailable.git"
    remote.rename(hidden)
    try:
        assert tick() == "recorded" and tick() == "idle"
    finally:
        hidden.rename(remote)
    assert latest(run)["receipt"]["commit"] == head(remote) == commit
    print("PASS lost push receipt replayed from disk with the remote offline", flush=True)
    assert owner.external_run(run)["state"] == "completed"
    assert not list(state.glob("work-*"))
    owner.revoke_runner(device)
    print("PASS independently approved fast-forward and push to isolated Git remote", flush=True)
