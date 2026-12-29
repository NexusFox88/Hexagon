"""Exercise the opt-in integration inside the upstream ASGI/device test process."""

import asyncio
import os
import secrets
import sys
from pathlib import Path
from uuid import uuid4

from hexagon import Hexagon


def attach(app):
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "examples/devpilot"))
    from bridge import install

    client = Hexagon.local(data_directory=os.environ.pop("HEXAGON_BRIDGE_TEST_DATA"))
    install(app, client, instance=uuid4(), binding_key=secrets.token_bytes(32))
    return client


async def check(client, base, key, payload, mode):
    import httpx

    prefix = base + "/api/v1/mobile/project/hexagon"
    headers = {"X-API-Key": key}
    endpoint = f"{prefix}/{mode}/{uuid4()}"
    async with httpx.AsyncClient(trust_env=False, timeout=30) as phone:
        missing = await phone.post(endpoint, json=payload)
        assert missing.status_code in (401, 403)
        first = await phone.post(endpoint, headers=headers, json=payload)
        assert first.status_code == 202
        run = first.json()["run"]
        events = prefix + "/" + run + "/events"
        initial = await phone.get(events, headers=headers)
        assert initial.status_code == 200
        saved = initial.json()["events"]
        assert saved[0]["type"] == "run.started"
        assert all(not e["type"].startswith("run.completed") for e in saved)
    async with httpx.AsyncClient(trust_env=False, timeout=30) as viewer:
        same = await viewer.post(endpoint, headers=headers, json=payload)
        assert same.status_code == 202 and same.json()["run"] == run
        changed = await viewer.post(
            endpoint, headers=headers, json={**payload, "message": "Different input"}
        )
        assert changed.status_code == 409
        denied = await viewer.get(events)
        assert denied.status_code in (401, 403)
        foreign = await asyncio.to_thread(client.track, "other", str(uuid4()))
        try:
            hidden = await viewer.get(
                prefix + "/" + foreign.id + "/events", headers=headers
            )
            assert hidden.status_code == 404
        finally:
            await asyncio.to_thread(foreign.finish)
        for _ in range(600):
            response = await viewer.get(
                events, headers=headers, params={"after": saved[-1]["id"]}
            )
            assert response.status_code == 200
            saved.extend(response.json()["events"])
            if saved[-1]["type"] in {"run.completed", "run.failed", "run.cancelled"}:
                break
            await asyncio.sleep(1)
        complete = await viewer.get(events, headers=headers)
        assert complete.json()["events"] == saved
        assert all(set(e) == {"id", "type"} for e in saved)
        types = [e["type"] for e in saved]
        assert types.count("agent.claimed") == types.count("run.completed") == 1
        assert "agent.error" not in types and "agent.tool_call" in types
        assert types[-1] == "run.completed"
        return len(types)
