import unittest
from types import SimpleNamespace
from unittest.mock import Mock

from compare import cancel_run, grade, inputs, run_once


class ComparisonTests(unittest.TestCase):
    def test_same_rows_no_labels(self):
        for case in ("duplicate", "distinct"):
            first, second = inputs(case, "baseline"), inputs(case, "candidate")
            self.assertEqual(first["csv"], second["csv"])
            self.assertNotEqual(first["instruction"], second["instruction"])
            self.assertEqual(set(first), {"instruction", "csv"})

    def test_no_currency_coercion(self):
        for value, ok in (
            (3275, True),
            ("3275", False),
            (3275.0, False),
            (5675, False),
        ):
            view = SimpleNamespace(
                session=SimpleNamespace(outputs={"approved_cents": value})
            )
            self.assertEqual(grade(view, 3275).passed, ok)

    def test_unknown_receipt(self):
        plane = Mock()
        plane.submit.side_effect = ConnectionError
        with self.assertRaises(ConnectionError):
            run_once(plane, "owned", "request", "distinct", "candidate")
        plane.submit.assert_called_once()
        plane.cancel.assert_not_called()

    def test_timeout_and_cancel(self):
        plane = Mock()
        plane.submit.return_value = {"id": "abc"}
        row = {"id": "abc", "session_id": "owned", "state": "running"}
        plane.run.return_value = row
        with self.assertRaisesRegex(TimeoutError, "abc"):
            run_once(plane, "owned", "request", "duplicate", "candidate", timeout=0)
        with self.assertRaises(ValueError):
            cancel_run(plane, "other", "abc")
        plane.cancel.assert_not_called()
        plane.run.side_effect = [
            row,
            dict(row, state="cancelled"),
            dict(row, state="completed"),
        ]
        self.assertEqual(cancel_run(plane, "owned", "abc"), "cancelled")
        self.assertEqual(cancel_run(plane, "owned", "abc"), "completed")
        plane.cancel.assert_called_once_with("abc")

    def test_fail_closed(self):
        plane = Mock()
        plane.submit.return_value = {"id": "abc"}
        row = {
            "id": "abc",
            "session_id": "owned",
            "state": "completed",
            "output": {"validation": {"status": "invalid"}},
        }
        for observation in (row, dict(row, session_id="other"), dict(row, id="other")):
            plane.run.return_value = observation
            with self.assertRaises(ValueError):
                run_once(plane, "owned", "request", "duplicate", "candidate")
        for state in ("failed", "cancelled"):
            plane.run.return_value = dict(row, state=state)
            with self.assertRaisesRegex(RuntimeError, state):
                run_once(plane, "owned", "request", "duplicate", "candidate")


if __name__ == "__main__":
    unittest.main()
