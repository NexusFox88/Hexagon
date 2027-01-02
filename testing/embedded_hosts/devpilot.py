"""Run DevPilot's ReAct loop unchanged. Only the model is scripted."""

import asyncio
import json
from tempfile import TemporaryDirectory
from pathlib import Path
from hexagon import Hexagon, Observer
from jarvis.agent.react_loop import ReactAgentLoop
from jarvis.tools.registry import ToolRegistry
from jarvis.tools.builtin.file import ReadFileTool


async def check(root):
    path = root / "order.txt"
    path.write_text("order-5489")
    db = root / "local.db"
    registry = ToolRegistry()
    registry.register(ReadFileTool)

    class Model:
        calls = 0

        async def chat(self, messages, system):
            self.calls += 1
            if self.calls == 1:
                return json.dumps(
                    dict(action="tool_call", tool="read_file", args={"path": str(path)})
                )
            assert "order-5489" in str(messages)
            return json.dumps(dict(action="final_answer", answer="order-5489"))

    obs = Observer.sqlite(db, "worker", "step")
    seen = []
    async for item in ReactAgentLoop(Model(), registry).run(
        "Read the order.", context={"workspace_root": str(root)}
    ):
        seen.append(item.type)
        if item.type in ("tool_call", "tool_result"):
            obs({"type": item.type})
        if item.type == "tool_call":
            assert obs.flush()
            first = Hexagon.embedded(db)
            cursor = first.track("worker", "step").replay()[-1]["id"]
            first.close()
        if item.type == "tool_result":
            assert "order-5489" in str(item.tool_result)
    assert obs.close()
    assert seen[-1] == "final_answer" and seen.count("tool_result") == 1, seen
    reopened = Hexagon.embedded(db)
    job = reopened.track("worker", "step")
    assert [row["type"] for row in job.replay(cursor)] == ["agent.tool_result"]
    assert "5489" not in str(job.export())
    reopened.close()
    print("DevPilot", seen, obs.stats)


with TemporaryDirectory() as temp:
    asyncio.run(check(Path(temp)))
