"""Use Twring's own scripted train model and LangGraph tool."""

import asyncio
from agent import graph_for, HumanMessage
from hexagon import Observer


async def run():
    seen = []
    obs = Observer(seen.append)
    graph = graph_for()
    for index in range(2):
        result = await graph.ainvoke(
            {"messages": [HumanMessage(content="When is the next train?")]},
            config={
                "configurable": {"thread_id": str(index)},
                "callbacks": [obs.langchain()] if not index else [],
            },
        )
        assert "next train leaves" in result["messages"][-1].content
        assert obs.close()
        assert seen == [dict(type="tool_call"), dict(type="tool_result")], seen
    print("Twring", obs.stats)


asyncio.run(run())
