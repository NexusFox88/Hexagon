"""A write guarded by a Hexagon operation. Only the host chooses the business key."""

from dataclasses import dataclass
from uuid import uuid4


@dataclass(frozen=True)
class Receipt:
    run: str
    operation: str
    revision: str
    generation: str
    ticket: str


def check_receipt(job, grant, receipt):
    if (
        not isinstance(receipt, Receipt)
        or not receipt.ticket
        or (receipt.run, receipt.operation, receipt.revision, receipt.generation)
        != (job.id, grant["operation_id"], grant["intent_ref"], grant["generation"])
    ):
        raise ValueError("Missing or mismatched ticket receipt")


def recover(job, step, revision, lookup, *, stop_id):
    """Call after the original writer has stopped. Empty lookup never grants a retry."""
    op = job.operation(step)
    saved = op.read()
    if not saved or saved["intent_ref"] != revision:
        raise ValueError("No matching operation")
    if saved["state"] == "applied":
        return saved["receipt_id"]
    if saved["state"] != "active":
        raise ValueError("Check the original decision")
    receipt = lookup(saved["generation"])
    check_receipt(job, saved, receipt)
    return op.resolve(
        saved, outcome="applied", receipt_id=receipt.ticket, stop_id=stop_id
    )["receipt_id"]


def submit_ticket(job, step, revision, create):
    """Only the holder of a new grant may create a ticket."""

    def write(grant):
        # The destination records this generation with the ticket, in one transaction.
        receipt = create(grant["generation"])
        check_receipt(job, grant, receipt)
        # The synchronous call returned a final receipt and no writer is running.
        return {
            "outcome": "applied",
            "receipt_id": receipt.ticket,
            "stop_id": str(uuid4()),
        }

    result = job.operation(step).perform(revision, write)
    if result["state"] != "applied":
        raise RuntimeError("Ticket outcome unresolved. Check the original request.")
    return result["receipt_id"]


def ticket_tool(job, step, revision, create):
    """Bind one authorized ticket to one stable step before handing it to the agent."""
    from strands import tool

    @tool
    def create_ticket() -> str:
        """Open the assigned support request and return its ticket ID."""
        return submit_ticket(job, step, revision, create)

    return create_ticket
