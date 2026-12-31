"""Run with the installed plugin and Binex. No control plane or credentials required."""

import asyncio
import os
from pathlib import Path
from unittest import IsolatedAsyncioTestCase
from unittest.mock import Mock, patch
from uuid import uuid4

from binex.cli.adapter_registry import register_workflow_adapters
from binex.models.artifact import Artifact, Lineage
from binex.models.task import TaskNode
from binex.plugins import PluginRegistry
from binex.runtime.orchestrator import Orchestrator
from binex.stores.backends.memory import InMemoryArtifactStore, InMemoryExecutionStore
from binex.workflow_spec.loader import load_workflow
from binex_hexagon import Adapter, Plugin

WORKFLOW = Path(__file__).resolve().parents[1] / "reconcile.yaml"


def new_task(**kwargs):
    return TaskNode(
        id=str(uuid4()), run_id=str(uuid4()), node_id="check",
        system_prompt="Review", agent="hexagon://a", deadline_ms=1000, **kwargs,
    )


class BinexTests(IsolatedAsyncioTestCase):
    def setUp(self):
        self.api = Mock()
        self.api.submit.return_value = {"id": "run"}
        self.api.run.return_value = {"state": "completed", "output": {"text": "OK"}}
        self.adapter = Adapter(self.api, "session", "binex:a")

    async def test_discovery_retry_and_fresh_orchestrator(self):
        answer = {"approved_cents": 3275}
        self.api.submit.side_effect = [TimeoutError(), {"id": "run"}, {"id": "run"}]
        self.api.run.return_value = {
            "state": "completed",
            "output": {"text": "I wrote the report.", "validation": {"status": "valid"},
                       "structured": answer},
        }
        session = str(uuid4())
        for _ in range(2):
            registry = PluginRegistry()
            registry.discover()
            store = InMemoryArtifactStore()
            runtime = Orchestrator(store, InMemoryExecutionStore())
            spec = load_workflow(WORKFLOW)
            with patch.dict(os.environ, {"HEXAGON_BINEX_SESSION_ID": session}), \
                    patch("binex_hexagon.Hexagon.local", return_value=self.api):
                register_workflow_adapters(runtime.dispatcher, spec, plugin_registry=registry)
                summary = await runtime.run_workflow(spec)
            self.assertEqual(summary.completed_nodes, 2)
            artifacts = await store.list_by_run(summary.run_id)
            by_node = {a.lineage.produced_by: a for a in artifacts}
            first = by_node["reconcile"]
            self.assertEqual(first.metadata["hexagon_run_id"], "run")
            self.assertEqual(by_node["receipt"].content, {first.id: answer})
        calls = self.api.submit.call_args_list
        self.assertEqual(calls, [calls[0]] * 3)
        self.assertEqual(calls[0].args[0], session)
        self.assertEqual(calls[0].args[2], "binex:returns-batch-71-r1")

    async def test_lineage_changes_without_changing_logical_input(self):
        for _ in range(2):
            task = new_task(inputs={"currency": "USD", "data": "${source.result}"})
            source = Artifact(id=str(uuid4()), run_id=task.run_id, type="result",
                              content={"quantity": 2}, lineage=Lineage(produced_by="source"))
            result, = await self.adapter.execute(task, [source], "trace")
            self.assertEqual(result.lineage.derived_from, [source.id])
            self.assertEqual(result.run_id, task.run_id)
            self.assertEqual(result.content, "OK")
        one, two = self.api.submit.call_args_list
        self.assertEqual(one, two)
        self.assertIn("USD", one.args[1])
        self.assertIn("quantity", one.args[1])

    async def test_invalid_or_missing_results_never_become_receipts(self):
        for response in [
            {"state": "failed"}, {"state": "cancelled"},
            {"state": "completed", "output": {"text": "3275"}},
            {"state": "completed", "output": {"text": "3275", "validation": {"status": "invalid"}}},
        ]:
            self.api.run.return_value = response
            with self.assertRaises((ValueError, RuntimeError)):
                await self.adapter.execute(new_task(config={"result": "structured"}), [], "trace")

    async def test_observer_disconnect_and_explicit_cancel(self):
        started = asyncio.Event()
        loop = asyncio.get_running_loop()

        def running(run_id):
            loop.call_soon_threadsafe(started.set)
            return {"state": "running"}

        self.api.run.side_effect = running
        for explicit in [False, True]:
            started.clear()
            task = new_task()
            pending = asyncio.create_task(self.adapter.execute(task, [], "trace"))
            await asyncio.wait_for(started.wait(), timeout=3)
            if explicit:
                await self.adapter.cancel(task.id)
            pending.cancel()
            with self.assertRaises(asyncio.CancelledError):
                await pending
            await self.adapter.cancel(task.id)
            self.assertEqual(self.api.cancel.call_count, int(explicit))
        self.api.cancel.assert_called_once_with("run")

    async def test_no_workflow_credentials_or_partial_inputs(self):
        with self.assertRaises(ValueError):
            Plugin().create_adapter("a", {"session_id": "another-session"})
        with self.assertRaises(ValueError):
            Plugin().create_adapter("a?key=123", {})
        incomplete = Artifact(id="item", run_id="r", type="result", status="partial",
                              lineage=Lineage(produced_by="source"))
        with self.assertRaises(ValueError):
            await self.adapter.execute(new_task(), [incomplete], "trace")
        self.api.submit.assert_not_called()
