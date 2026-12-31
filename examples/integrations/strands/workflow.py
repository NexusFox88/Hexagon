"""Reproduce a lost response inside a PraisonAI workflow."""

from uuid import uuid4

from hexagon import Hexagon
from praisonaiagents.workflows import Workflow
from ticket import Receipt, recover, submit_ticket


def exercise(job=None):
    tickets = []
    step, revision = "invoice_ticket", "invoice_v1"

    def create(generation):
        # The destination commits, then the caller loses the response.
        receipt = Receipt(
            job.id if job else "baseline", step, revision, generation, str(uuid4())
        )
        tickets.append(receipt)
        raise TimeoutError("Lost ticket receipt")

    def submit(context):
        if not job:
            return create(str(uuid4()))
        return submit_ticket(job, step, revision, create)

    workflow = Workflow(steps=[submit])
    failed = workflow.run("Open the duplicate invoice ticket")
    assert failed["status"] == "failed"
    print("Guarded" if job else "Baseline", len(tickets), "ticket(s)")
    if not job:
        assert len(tickets) == 4
        return

    assert len(tickets) == 1

    # The synchronous function returned control and has no pending work.
    def lookup(generation):
        matches = [t for t in tickets if t.generation == generation]
        return matches[0] if len(matches) == 1 else None

    original = recover(job, step, revision, lookup, stop_id=str(uuid4()))
    resumed = workflow.run("Open the duplicate invoice ticket")
    assert (
        resumed["status"] == "completed"
        and resumed["output"] == original == tickets[0].ticket
    )
    assert len(tickets) == 1
    job.finish()
    print("Workflow recovered the original ticket")


if __name__ == "__main__":
    exercise()
    exercise(Hexagon.local().track("praisonai", str(uuid4())))
