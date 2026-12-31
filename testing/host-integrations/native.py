"""Exercise native host dispatch against a disposable Hexagon server."""

import asyncio
import json
import sys
from pathlib import Path
from uuid import uuid4

from hexagon import Hexagon, HexagonError

sys.path.insert(0, str(Path.cwd() / "examples/integrations/tools"))
from workflow import key, resume_batch, write

name, root = sys.argv[1:3]


def client(role):
    c = json.loads((Path(root) / (role + ".json")).read_text())
    return Hexagon(c["base"], c["token"])


app = client("client")
job = app.track("checkout", str(uuid4()))
owner = client("owner").tracked(job.id)
effects = []
step = "first"


def execute(grant):
    receipt = str(uuid4())
    effects.append(receipt)
    return dict(outcome="applied", stop_id=str(uuid4()), receipt_id=receipt)


def order() -> str:
    """Record this customer's confirmed order."""
    return write(app.tracked(job.id), "cart", step, "same", execute)["receipt_id"]


async def run():
    global step
    if name == "adk":
        from google.adk.tools import FunctionTool

        async def invoke():
            return await FunctionTool(order).run_async(args={}, tool_context=None)

    if name == "framework":
        from agent_framework import tool

        async def invoke():
            return await tool(order).invoke(arguments={}, skip_parsing=True)

    if name == "nanobot":
        from nanobot.agent.tools.base import Tool
        from nanobot.agent.tools.registry import ToolRegistry

        class Purchase(Tool):
            name = "purchase"
            parameters = {"type": "object", "properties": {}}
            description = "Record this order."

            async def execute(self, **kwargs):
                return order()

        async def invoke():
            registry = ToolRegistry()
            registry.register(Purchase())
            return await registry.execute("purchase", {})

    if name == "crew":
        from crewai.tools import tool

        async def invoke():
            return tool("purchase")(order).run()

    if name in {"adk", "framework", "crew", "nanobot"}:
        first = await invoke()
        assert first == effects[0] and len(effects) == 1
        assert await invoke() == first and len(effects) == 1
        batch = [("lookup", "sku", "v1"), ("write", step, "same")]
        assert resume_batch(app.tracked(job.id), "cart", batch, str) == ["sku", first]
        assert resume_batch(app.tracked(job.id), "other", batch, str) is None
        step = "second"
        assert await invoke() != first and len(effects) == 2
        print(name, "native tool reopened one receipt and a new order wrote once")
    elif name == "langgraph":
        from langgraph.graph import StateGraph, START, END
        from langgraph.checkpoint.memory import InMemorySaver
        from langgraph.types import interrupt, Command
        from typing import TypedDict

        class Ticket(TypedDict):
            branch: str
            receipt: str

        def decide(state):
            branch = state["branch"]
            op = app.tracked(job.id).operation(branch)
            point = op.read() or op.request("transfer")
            vote = interrupt(point)
            permitted = owner.operation(branch).decide(point, vote)
            assert permitted["state"] == "approved"
            return dict(
                receipt=op.perform(
                    "transfer", execute, review={"generation": point["generation"]}
                )["receipt_id"]
            )

        saver = InMemorySaver()

        def build():
            workflow = StateGraph(Ticket)
            workflow.add_node("vote", decide)
            workflow.add_edge(START, "vote")
            workflow.add_edge("vote", END)
            return workflow.compile(checkpointer=saver)

        configs = [{"configurable": {"thread_id": x}} for x in ["a", "b"]]
        for conf in configs:
            build().invoke({"branch": conf["configurable"]["thread_id"]}, conf)
        stale = build().get_state(configs[0]).config
        out = build().invoke(Command(resume=True), configs[0])
        assert out["receipt"] == effects[0]
        assert app.tracked(job.id).operation("b").read()["state"] == "waiting"
        try:
            build().invoke(Command(resume=True), stale)
        except HexagonError as exc:
            assert exc.status == 409 and exc.code == "approval_unavailable"
        else:
            raise AssertionError("Old checkpoint accepted a second decision")
        assert len(effects) == 1
        assert build().invoke(Command(resume=True), configs[1])["receipt"] == effects[1]
        assert len(effects) == 2
        print(
            "LangGraph interrupted two threads, restored both and replayed an old checkpoint"
        )
    elif name == "langflow":
        from lfx.graph.checkpoint.schema import GraphCheckpoint
        from lfx.graph.checkpoint.store import InMemoryCheckpointStore
        from lfx.graph.checkpoint.resume import resume_graph_with_decision

        checkout = order()
        requests = [job.operation(x).request("invoice") for x in ("a", "b")]
        snapshot = GraphCheckpoint(
            run_id=job.id,
            user_id="shop",
            session_id="cart",
            flow_payload={"nodes": [], "edges": []},
            human_input_decisions={"paid": {"receipt": checkout}},
        )
        original = GraphCheckpoint.model_validate_json(snapshot.model_dump_json())
        request = "a:" + job.id
        graph = resume_graph_with_decision(
            original, InMemoryCheckpointStore(), request, {"approved": True}
        )
        assert graph.human_input_decisions["paid"]["receipt"] == order()
        assert "b:" + job.id not in graph.human_input_decisions
        owner.operation("a").decide(
            requests[0], graph.human_input_decisions[request]["approved"]
        )
        assert job.operation("b").read()["state"] == "waiting" and len(effects) == 1
        for i, x in enumerate(["a", "b"]):
            owner.operation(x).decide(owner.operation(x).read(), False)
        print("Langflow runtime restored a human decision, retaining a sibling receipt")
    else:
        raise RuntimeError(name)
    job.finish()


asyncio.run(run())
