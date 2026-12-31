"""A resume must belong to the same session and business request."""

import sqlite3
import tempfile
import unittest
from contextlib import contextmanager
from dataclasses import replace
from pathlib import Path

from agent_framework.exceptions import WorkflowCheckpointException
from dispatch import Assignment, execute
from replay import Receiver


class LostReply(Exception):
    pass


class CommitThenRaise:
    def __init__(self, receiver):
        self.receiver = receiver

    def submit(self, *args):
        self.receiver.submit(*args)
        raise LostReply


class DispatchTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)
        self.task = Assignment("shop", "batch-71", "Reconcile returns")
        self.receiver = Receiver(self.folder, True)
        with self.assertRaises(LostReply):
            await execute(
                self.folder, CommitThenRaise(self.receiver), self.task, resume=False
            )

    def rows(self):
        with sqlite3.connect(self.receiver.db) as db:
            return db.execute("SELECT id FROM jobs").fetchall()

    @contextmanager
    def rejected(self, reason):
        with self.assertRaises(WorkflowCheckpointException) as failure:
            yield
        self.assertIsInstance(failure.exception.__cause__, ValueError)
        self.assertIn(reason, str(failure.exception.__cause__))

    async def test_restart(self):
        (original,) = self.rows()
        receipt = await execute(self.folder, self.receiver, self.task, resume=True)
        self.assertEqual((receipt,), original)
        self.assertEqual(self.rows(), [original])

    async def test_final_checkpoint(self):
        rid = await execute(self.folder, self.receiver, self.task, resume=True)
        # This object cannot submit a job. Recovery must use persisted state.
        self.assertEqual(
            await execute(self.folder, object(), self.task, resume=True), rid
        )
        with self.rejected("Checkpoint belongs"):
            await execute(
                self.folder,
                object(),
                replace(self.task, session_id="other"),
                resume=True,
            )
        with self.rejected("Request content changed"):
            await execute(
                self.folder,
                object(),
                replace(self.task, instruction="Different"),
                resume=True,
            )

    async def test_wrong_scope(self):
        for changed in (
            replace(self.task, session_id="other"),
            replace(self.task, request_id="batch-72"),
        ):
            with (
                self.subTest(changed=changed),
                self.rejected("Checkpoint belongs"),
            ):
                await execute(self.folder, self.receiver, changed, resume=True)
        self.assertEqual(len(self.rows()), 1)

    async def test_guard_changed_input(self):
        with self.rejected("Request content changed"):
            await execute(
                self.folder,
                self.receiver,
                replace(self.task, instruction="Change batch"),
                resume=True,
            )
        self.assertEqual(len(self.rows()), 1)


if __name__ == "__main__":
    unittest.main()
