import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, call

from pi_log import export_pi


class PiLogTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "out.jsonl"
        self.api = Mock()
        self.api.run.return_value = {"state": "completed"}
        self.first = {"events": [
            {"id": "4", "type": "agent.initialized", "data": {"harness": {"id": "pi"}}},
            {"id": "6", "type": "harness.stdout", "data": {"text": '{"type":"mess'}},
            {"id": "7", "type": "harness.stderr", "data": {"text": "private diagnostics"}},
        ]}
        self.last = {"events": [
            {"id": "10", "type": "harness.stdout", "data": {"text": 'age_end"}\n'}},
            {"id": "12", "type": "run.completed"},
        ]}

    def test_split_message_across_nonconsecutive_pages(self):
        self.api.events.side_effect = [self.first, self.last]
        export_pi(self.api, "r", self.path)
        self.assertEqual(self.api.events.call_args_list,
                         [call("r", after="0"), call("r", after="7")])
        self.assertEqual(json.loads(self.path.read_text()), {"type": "message_end"})
        self.assertEqual(self.path.stat().st_mode & 0o077, 0)

    def test_no_overwrite(self):
        self.path.write_text("original")
        self.api.events.side_effect = [self.first, self.last]
        with self.assertRaises(FileExistsError):
            export_pi(self.api, "r", self.path)
        self.assertEqual(self.path.read_text(), "original")

    def test_no_partial_log(self):
        for bad in (self.first, {"events": []}, {"events": [self.last["events"][1]]}):
            self.api.events.side_effect = [self.first, bad]
            with self.assertRaises(ValueError):
                export_pi(self.api, "r", self.path)
            self.assertFalse(self.path.exists())
        self.first["events"][0]["data"]["harness"]["id"] = "another-harness"
        self.api.events.side_effect = [self.first, self.last]
        with self.assertRaises(ValueError):
            export_pi(self.api, "r", self.path)
        self.assertFalse(self.path.exists())
