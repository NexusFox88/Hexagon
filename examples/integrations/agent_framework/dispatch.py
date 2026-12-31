"""Hand one host-authorized batch to Hexagon from a Microsoft Agent Framework workflow."""

import asyncio
import json
from dataclasses import dataclass
from hashlib import sha256

from agent_framework import (
    Executor,
    FileCheckpointStorage,
    WorkflowBuilder,
    WorkflowContext,
    handler,
)


@dataclass(frozen=True)
class Assignment:
    session_id: str
    request_id: str
    instruction: str

    @property
    def reference(self) -> str:
        return json.dumps([self.session_id, self.request_id], separators=(",", ":"))


class Dispatch(Executor):
    """Return the accepted Run ID. The caller still needs to check completion."""

    def __init__(self, client, assignment: Assignment):
        super().__init__(id="dispatch")
        self.client = client
        self.assignment = assignment
        self.run_id = None

    async def on_checkpoint_save(self):
        return {
            "reference": self.assignment.reference,
            "input_digest": sha256(self.assignment.instruction.encode()).hexdigest(),
            "run_id": self.run_id,
        }

    async def on_checkpoint_restore(self, state):
        if state.get("reference") != self.assignment.reference:
            raise ValueError("Checkpoint belongs to a different request")
        if (
            state.get("input_digest")
            != sha256(self.assignment.instruction.encode()).hexdigest()
        ):
            raise ValueError("Request content changed")
        self.run_id = state["run_id"]

    @handler
    async def send(self, reference: str, ctx: WorkflowContext[None, str]) -> None:
        task = self.assignment
        if reference != task.reference:
            raise ValueError("Checkpoint belongs to a different request")
        accepted = await asyncio.to_thread(
            self.client.submit, task.session_id, task.instruction, task.request_id
        )
        self.run_id = accepted["id"]
        await ctx.yield_output(self.run_id)


class Prepare(Executor):
    @handler
    async def run(self, batch: str, ctx: WorkflowContext[str]) -> None:
        await ctx.send_message(batch)


async def execute(folder, client, assignment, *, resume):
    # Dedicate one private checkpoint directory to this tenant and batch.
    store = FileCheckpointStorage(folder / "checkpoints")
    prepare = Prepare(id="prepare")
    dispatch = Dispatch(client, assignment)
    workflow = (
        WorkflowBuilder(
            name="returns", start_executor=prepare, checkpoint_storage=store
        )
        .add_edge(prepare, dispatch)
        .build()
    )
    if resume:
        checkpoint = await store.get_latest(workflow_name=workflow.name)
        if not checkpoint:
            raise RuntimeError("Missing checkpoint")
        result = await workflow.run(checkpoint_id=checkpoint.checkpoint_id)
    else:
        result = await workflow.run(message=assignment.reference)
    # Resuming the final checkpoint emits no new output.
    outputs = result.get_outputs()
    if not dispatch.run_id or (outputs and outputs != [dispatch.run_id]):
        raise RuntimeError("Missing or inconsistent Run receipt")
    return dispatch.run_id
