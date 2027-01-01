import os
import subprocess
import tempfile
import unittest
from pathlib import Path


class TagValidationTests(unittest.TestCase):
    def test_verify_release_event_before_contacting_github(self):
        script = Path(__file__).resolve().parents[2] / "tooling/verify-sdk-tag.sh"
        with tempfile.TemporaryDirectory() as path:
            root = Path(path)
            for name, result in (("git", "a" * 40), ("gh", "sdk-v1.2.3")):
                command = root / name
                command.write_text("#!/bin/sh\necho " + result + "\n")
                command.chmod(0o700)
            for tag, sha, expected in [("sdk-v1.2.3", "a", 0), ("sdk-v1.2.3", "b", 1),
                                       ("sdk-v2.0.0", "a", 1)]:
                with self.subTest(tag=tag, sha=sha):
                    result = subprocess.run(
                        ["bash", script, "1.2.3"], cwd=root, capture_output=True,
                        env=dict(os.environ, PATH=path + os.pathsep + os.environ["PATH"],
                                 GITHUB_EVENT_NAME="release", GITHUB_REF="refs/tags/" + tag,
                                 GITHUB_SHA=sha * 40))
                    self.assertEqual(result.returncode, expected)
