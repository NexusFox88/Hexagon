"""Check the CLI's workspace lifecycle without a provider or credentials."""

import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import engine

# Keep a real database open until process exit, as an upstream module may do.
DEVICE = """
import os
import sqlite3
import sys
from pathlib import Path

_, flag, code, workspace = sys.argv
assert flag == '--worker'
assert Path(workspace).is_absolute()
assert Path.cwd().samefile(Path(os.environ['HOME']))
assert Path.cwd().samefile(Path(os.environ['USERPROFILE']))
assert not Path.cwd().samefile(Path(workspace))
db = sqlite3.connect('chat.db')
db.execute('CREATE TABLE messages (text TEXT)')
db.commit()
Path(workspace, 'seen').write_text(str(Path.cwd()), encoding='utf-8')
sys.exit(int(code))
"""


class HomeLifecycle(unittest.TestCase):
    def test_cleanup_after_child_exit(self):
        original = Path.cwd()
        with tempfile.TemporaryDirectory() as directory:
            workspace = Path(directory).resolve()
            script = workspace / "device.py"
            script.write_text(DEVICE)
            for status in (0, 1):
                with (
                    self.subTest(status=status),
                    patch.object(engine, "__file__", str(script)),
                ):
                    relative = (
                        os.path.relpath(workspace, original)
                        if workspace.drive == original.drive
                        else workspace
                    )
                    self.assertEqual(engine.execute(str(status), relative), status)
                    file = workspace / "seen"
                    home = Path(file.read_text(encoding="utf-8"))
                    self.assertFalse(home.exists())
                    self.assertTrue(Path.cwd().samefile(original))
                    file.unlink()

    def test_worker_hides_upstream_errors(self):
        with (
            patch.object(engine, "run", side_effect=RuntimeError("private message")),
            patch.object(engine, "signal") as signal,
        ):
            with self.assertRaises(SystemExit) as caught:
                engine.worker("react", Path.cwd(), "exercise")
            self.assertEqual(caught.exception.code, 1)
            self.assertEqual(signal.call_args.kwargs["error"], "RuntimeError")
            self.assertNotIn("private message", str(signal.call_args))


if __name__ == "__main__":
    unittest.main()
