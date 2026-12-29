"""Check isolated workspace lifecycle without starting a provider or reading secrets."""

import os
import unittest
from pathlib import Path
from unittest.mock import patch

import engine


class HomeLifecycle(unittest.TestCase):
    def test_cleanup_on_completion_and_failure(self):
        original = Path.cwd()
        for failing in (False, True):
            homes = []

            async def observe(
                home, mode, workspace, prompt, homes=homes, failing=failing
            ):
                homes.append(home)
                self.assertTrue(workspace.samefile(original))
                self.assertTrue(Path.cwd().samefile(home))
                self.assertEqual(Path(os.environ["USERPROFILE"]), home)
                self.assertEqual(Path(os.environ["HOME"]), home)
                (home / "prompt").write_text(prompt)
                if failing:
                    raise RuntimeError("private message")

            with (
                self.subTest(failing=failing),
                patch.dict(os.environ),
                patch.object(engine, "run", observe),
                patch.object(engine, "signal") as signal,
            ):
                if failing:
                    with self.assertRaises(SystemExit) as caught:
                        engine.execute("react", ".", "exercise")
                    self.assertEqual(caught.exception.code, 1)
                    self.assertEqual(signal.call_args.kwargs["error"], "RuntimeError")
                    self.assertNotIn("private message", str(signal.call_args))
                else:
                    engine.execute("react", ".", "exercise")
                    signal.assert_not_called()
                self.assertTrue(Path.cwd().samefile(original))
                self.assertEqual(len(homes), 1)
                self.assertFalse(homes[0].exists())


if __name__ == "__main__":
    unittest.main()
