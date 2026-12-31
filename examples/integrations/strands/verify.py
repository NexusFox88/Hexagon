"""Adversarial receipt checks against a running Hexagon control plane."""

from dataclasses import replace
from unittest import TestCase, main
from uuid import uuid4

from hexagon import Hexagon
from ticket import Receipt, recover, submit_ticket

STEP = "invoice_ticket"
REVISION = "invoice_v1"


class TicketTests(TestCase):
    def setUp(self):
        self.job = Hexagon.local().track("ticket_tests", str(uuid4()))
        self.addCleanup(self.job.finish)
        self.writes = []

    def create(self, generation):
        ticket = Receipt(self.job.id, STEP, REVISION, generation, str(uuid4()))
        self.writes.append(ticket)
        return ticket

    def submit(self, revision=REVISION):
        return submit_ticket(self.job, STEP, revision, self.create)

    def reconcile(self, receipt):
        return recover(
            self.job, STEP, REVISION, lambda generation: receipt, stop_id=str(uuid4())
        )

    def test_changed_intent(self):
        ticket = self.submit()
        self.assertEqual(ticket, self.submit())
        with self.assertRaisesRegex(ValueError, "intent_conflict"):
            self.submit("invoice_v2")
        self.assertEqual(len(self.writes), 1)

    def test_unconfirmed_delivery(self):
        def timeout(generation):
            self.create(generation)
            raise TimeoutError

        with self.assertRaises(TimeoutError):
            submit_ticket(self.job, STEP, REVISION, timeout)
        (ticket,) = self.writes
        for invalid in (
            None,
            [ticket, ticket],
            replace(ticket, run=str(uuid4())),
            replace(ticket, operation="another"),
            replace(ticket, revision="invoice_v2"),
            replace(ticket, generation=str(uuid4())),
            replace(ticket, ticket=""),
        ):
            with self.subTest(receipt=invalid), self.assertRaises(ValueError):
                self.reconcile(invalid)
            with self.assertRaises(RuntimeError):
                self.submit()
            self.assertEqual(self.job.operation(STEP).read()["state"], "active")
        self.assertEqual(ticket.ticket, self.reconcile(ticket))
        self.assertEqual(ticket.ticket, self.reconcile(None))
        self.assertEqual(ticket.ticket, self.submit())
        self.assertEqual(len(self.writes), 1)

    def test_untrusted_write_result(self):
        with self.assertRaises(ValueError):
            submit_ticket(
                self.job,
                STEP,
                REVISION,
                lambda g: replace(self.create(g), generation=str(uuid4())),
            )
        with self.assertRaises(RuntimeError):
            self.submit()
        self.assertEqual(self.reconcile(self.writes[0]), self.writes[0].ticket)
        self.assertEqual(len(self.writes), 1)


if __name__ == "__main__":
    main()
