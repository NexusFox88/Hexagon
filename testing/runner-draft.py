"""Simulate ambiguous API responses using a disposable local runner ledger."""

import json
import os
import subprocess
import tempfile
from pathlib import Path
from unittest import TestCase, main

from hexagon.runner import ledger
from hexagon.workspace import _draft


class DraftTest(TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        root = Path(folder.name).resolve()
        repo = root / "repo"
        repo.mkdir()

        def git(*args):
            return subprocess.check_output(
                [
                    "git",
                    "-c",
                    "core.hooksPath=" + os.devnull,
                    "-c",
                    "user.name=Test",
                    "-c",
                    "user.email=test@example.invalid",
                    *args,
                ],
                cwd=repo,
                text=True,
            ).strip()

        git("init", "-q", "-b", "review/feature")
        git("commit", "-qm", "initial", "--allow-empty")
        self.base = git("rev-parse", "HEAD")
        git("commit", "-qm", "approved", "--allow-empty")
        self.sha = git("rev-parse", "HEAD")
        git("remote", "add", "origin", "https://github.com/example/review.git")
        state = root / "device"
        server = "http://127.0.0.1:8181"
        config = {
            "root": str(repo),
            "tasks": {
                "review": {"delivery": {"branch": "review/feature", "remote": "origin"}}
            },
        }
        receipt = {"state": "succeeded", "commit": self.sha}
        snapshot = {
            "kind": "push",
            "base": self.base,
            "revision": "r",
            "commit": self.sha,
            "profile": "test",
        }
        with ledger(state) as db:
            db.execute(
                "INSERT INTO identity VALUES(1,?,?,?,?)",
                ("device", server, "unused", json.dumps(config)),
            )
            db.execute(
                "INSERT INTO actions VALUES('job','push','binding',?,NULL)",
                (json.dumps(receipt),),
            )
            db.execute(
                "INSERT INTO snapshots VALUES('job','push',?)", (json.dumps(snapshot),)
            )
            db.commit()
        action = {
            "task": "review",
            "run_id": "job",
            "runner_id": "device",
            "profile": "test",
            "action_id": "push",
            "operation": "push",
            "state": "succeeded",
            "proposal": {"revision": "r", "base": self.base},
            "approval": "r",
            "receipt": receipt,
            "review": {"branch": "review/feature"},
        }
        self.opts = {
            "state": state,
            "server": server,
            "run": "job",
            "action": action,
            "repository": "example/review",
            "base": "main",
            "title": "Boundary test",
            "revision": "r",
            "api": self.api,
        }
        self.posts = 0
        self.visible = False
        self.tip = self.sha
        self.repo = {"full_name": "example/review"}

    def api(self, path, body=None):
        if body:
            self.posts += 1
            self.assertTrue(body["draft"])
            raise TimeoutError("acknowledgement lost")
        if "/pulls?" in path:
            if not self.visible:
                return []
            return [
                {
                    "head": {
                        "ref": "review/feature",
                        "sha": self.sha,
                        "repo": self.repo,
                    },
                    "base": {"ref": "main", "sha": self.base, "repo": self.repo},
                    "number": 3,
                    "html_url": "https://github.com/example/review/pull/3",
                    "state": "open",
                    "draft": True,
                }
            ]
        return {"object": {"sha": self.base if path.endswith("/main") else self.tip}}

    def test_ambiguous_create(self):
        with self.assertRaisesRegex(RuntimeError, "reconciliation"):
            _draft(**self.opts)
        with self.assertRaisesRegex(ValueError, "reconciliation"):
            _draft(**self.opts)
        self.visible = True
        self.assertEqual(_draft(**self.opts)["number"], 3)
        self.assertEqual(self.posts, 1)

    def test_wrong_approval_or_device_or_ref(self):
        for kw in [
            {"revision": "stale"},
            {"server": "https://example.invalid"},
            {"repository": "other/review"},
            {"base": "review/feature"},
        ]:
            with self.assertRaises(ValueError):
                _draft(**{**self.opts, **kw})
        self.tip = "moved"
        with self.assertRaisesRegex(ValueError, "changed_head"):
            _draft(**self.opts)
        self.assertEqual(self.posts, 0)


if __name__ == "__main__":
    main()
