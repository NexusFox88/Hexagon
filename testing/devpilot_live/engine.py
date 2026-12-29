"""Run an upstream DevPilot mobile endpoint with its real, loopback-paired device.

The calling process supplies an isolated copy of the public shop fixture. Only
structural events leave this process. Model output and device credentials stay local.
"""

import asyncio
import base64
import contextlib
import json
import logging
import os
import secrets
import shlex
import shutil
import socket
import subprocess
import sys
import tempfile
import warnings
from pathlib import Path


def signal(kind, **fields):
    print(json.dumps(dict(kind=kind, **fields)), file=sys.__stdout__, flush=True)


def guard(test, reason):
    if not test:
        raise ValueError(reason)


async def run(home, mode, workspace, prompt):
    import httpx
    import uvicorn
    from fastapi import Depends, FastAPI

    key = secrets.token_urlsafe(32)
    origin = os.environ["MINIMAX_ANTHROPIC_BASE_URL"].rstrip("/")
    ci = (
        os.environ.get("GITHUB_ACTIONS") == "true"
        and origin == "http://127.0.0.1:11434"
    )
    guard(
        ci or origin == "https://api.minimaxi.com/anthropic",
        "unexpected_model_endpoint",
    )
    model = os.environ["MINIMAX_ANTHROPIC_MODEL"]
    api_key = os.environ["MINIMAX_ANTHROPIC_API_KEY"]
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    base = "http://127.0.0.1:" + str(sock.getsockname()[1])
    os.environ.update(
        JARVIS_SERVER=base,
        JARVIS_API_KEY=key,
        JARVIS_REQUIRE_API_KEY="true",
        JARVIS_DEVICE_NAME="shop-workstation",
        JARVIS_FREELLM_API_KEY=api_key,
        JARVIS_FREELLM_API_URL=origin.removesuffix("/anthropic") + "/v1",
        JARVIS_FREELLM_MODEL=model,
        NO_PROXY="127.0.0.1,localhost",
        no_proxy="127.0.0.1,localhost",
    )
    from jarvis.api.middleware.auth import verify_api_key
    from jarvis.api.v1 import agent_ws
    from jarvis.api.v1.mobile.agent_stream import agent_stream
    from jarvis.api.v1.mobile.external_agents import claude_code_stream
    from jarvis.tools.builtin.paired_fs import PairedReadFileTool, PairedWriteFileTool
    from jarvis.tools.registry import tool_registry
    from jarvis_agent import PAIRING_CODE, JarvisAgent

    tool_registry.clear()
    for capability in (PairedReadFileTool, PairedWriteFileTool):
        tool_registry.register(capability)

    paths = {
        "react": "/api/v1/mobile/project/ai/agent-stream",
        "claude": "/api/v1/mobile/project/ai/claude-code-stream",
    }
    bridge_client = None
    if os.environ.get("HEXAGON_BRIDGE_TEST_DATA"):
        from bridge_probe import attach
        from jarvis.main import create_app

        app = create_app()
        bridge_client = attach(app)
    else:
        app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
        # Expose just the authenticated socket and the two streaming handlers.
        app.add_api_websocket_route(
            "/api/v1/ws/agents/{device_id}", agent_ws.agent_websocket_endpoint
        )
        for route, endpoint in (
            ("react", agent_stream),
            ("claude", claude_code_stream),
        ):
            app.add_api_route(
                paths[route],
                endpoint,
                methods=["POST"],
                dependencies=[Depends(verify_api_key)],
            )

    pending = home / "prompt"
    legacy = "/tmp/.jarvis_claude_prompt.txt"
    encode = base64.b64encode(prompt.encode()).decode()
    cli = shutil.which("claude.cmd" if os.name == "nt" else "claude")
    windows = os.name == "nt"
    script = home / "review.ps1"
    if mode == "claude":
        guard(cli, "cli_required")
    seen = []
    paths_allowed = {
        workspace,
        workspace / "shop",
        workspace / "tests",
        workspace / "shop/delivery.py",
        workspace / "shop/__init__.py",
        workspace / "tests/test_delivery.py",
        workspace / "pyproject.toml",
    }

    class ScopedDevice(JarvisAgent):
        def log(self, *args, **kwargs):
            pass

        async def handle_message(self, msg):
            data = json.loads(msg)
            op = data.get("type")
            if (
                windows
                and mode == "claude"
                and op == "file_write"
                and data.get("path") == "~/_jarvis_claude_run.ps1"
            ):
                guard(encode in data["content"], "prompt_mismatch")
                # The upstream marker file is not executed. Invoke only the fixed CLI below.
                pending.write_text(prompt, encoding="utf-8")
                return await self._send(
                    {
                        "type": "file_result",
                        "request_id": data["request_id"],
                        "success": True,
                        "path": str(script),
                    }
                )
            if op in ("file_read", "file_write", "directory_list"):
                path = Path(data.get("path", "")).resolve()
                if path not in paths_allowed or (
                    op == "file_write" and path != workspace / "shop/delivery.py"
                ):
                    return await self._send(
                        {
                            "type": "error",
                            "request_id": data["request_id"],
                            "error": "out_of_scope",
                        }
                    )
                if op == "file_write":
                    data["create_backup"] = False
                    msg = json.dumps(data)
            elif op not in ("ping", "execute", "execute_stream"):
                return await self._send(
                    {
                        "type": "error",
                        "request_id": data["request_id"],
                        "error": "unsupported",
                    }
                )
            await super().handle_message(msg)

        async def execute(self, cmd, timeout=120, cwd=None):
            # Move the upstream fixed /tmp path into this run's private directory.
            if mode != "claude":
                return {"success": False, "exit_code": 1, "stderr": "not_granted"}
            allowed = {
                "claude --version": shlex.join([cli, "--version"]),
                "uname 2>nul || echo Windows": "uname",
                f'printf "%s" "{encode}" | base64 -d > {legacy}': 'printf "%s" '
                + shlex.quote(encode)
                + " | base64 -d > "
                + shlex.quote(str(pending)),
                f"rm -f {legacy}": "rm -f " + shlex.quote(str(pending)),
            }
            if windows:
                allowed = {
                    "claude --version": "claude.cmd --version",
                    "uname 2>nul || echo Windows": "echo Windows",
                    f'del "{script}" 2>nul': "ver",
                }
            if cmd not in allowed:
                return {"success": False, "exit_code": 1, "stderr": "not_granted"}
            return await super().execute(allowed[cmd], timeout, str(home))

        async def execute_stream(self, cmd, timeout=300, request_id=None, cwd=None):
            # Only the DevPilot CLI invocation for this exact workspace and input is allowed.
            expected = f'cd "{workspace}" && claude -p "$(cat {legacy})" --output-format stream-json --verbose'
            if windows:
                expected = (
                    f'powershell -NoProfile -ExecutionPolicy Bypass -File "{script}"'
                )
            guard(
                mode == "claude"
                and cmd == expected
                and pending.read_text(encoding="utf-8") == prompt,
                "cli_scope",
            )
            args = [
                cli,
                "--bare",
                "--restricted",
                "--strict-mcp-config",
                "--disable-slash-commands",
                "--no-session-persistence",
                "--model",
                model,
                "--tools",
                "Read",
                "Edit",
                "--allowedTools",
                "Read",
                "Edit",
                "--permission-mode",
                "acceptEdits",
                "--output-format",
                "stream-json",
                "--verbose",
                "-p",
            ]
            # The CLI reads credentials from its own environment, never from argv.
            command = shlex.join(args) + " < " + shlex.quote(str(pending))
            if windows:
                guard(
                    model.replace("-", "").replace(".", "").replace(":", "").isalnum(),
                    "invalid_model",
                )
                command = (
                    subprocess.list2cmdline(["claude.cmd", *args[1:]])
                    + ' < "'
                    + str(pending)
                    + '"'
                )
            signal("cli_started")
            await super().execute_stream(command, timeout, request_id, str(workspace))

    config = uvicorn.Config(
        app,
        log_config=None,
        access_log=False,
        lifespan="on" if bridge_client else "off",
        ws="websockets-sansio",
    )
    server = uvicorn.Server(config)
    serving = asyncio.create_task(server.serve(sockets=[sock]))
    agent = ScopedDevice()
    try:
        for _ in range(100):
            if server.started:
                break
            await asyncio.sleep(0.05)
        guard(server.started and await agent.connect(), "device_connection")
        signal("paired", protocol=3)

        async def pump():
            async for msg in agent.ws:
                await agent.handle_message(msg)

        pumping = asyncio.create_task(pump())
        if mode == "claude":
            os.environ.update(
                ANTHROPIC_AUTH_TOKEN=api_key,
                ANTHROPIC_MODEL=model,
                ANTHROPIC_BASE_URL=origin,
                ANTHROPIC_DEFAULT_HAIKU_MODEL=model,
                CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC="1",
                CLAUDE_CONFIG_DIR=str(home / "cli"),
            )
        payload = {
            "message": prompt,
            "workspace_root": str(workspace),
            "pairing_code": PAIRING_CODE,
        }
        if mode == "react":
            payload.update(model=model, max_steps=7)
        if bridge_client:
            from bridge_probe import check

            count = await check(bridge_client, base, key, payload, mode)
            signal("bridge_complete", events=count)
            return
        ended = False
        async with (
            httpx.AsyncClient(trust_env=False, timeout=300 if ci else 180) as http,
            http.stream(
                "POST", base + paths[mode], json=payload, headers={"X-API-Key": key}
            ) as resp,
        ):
            guard(resp.status_code == 200, "http_status")
            async for line in resp.aiter_lines():
                if line == "data: [DONE]":
                    ended = True
                    break
                if not line.startswith("data: "):
                    continue
                evt = json.loads(line[6:])
                name = evt["type"]
                seen.append(name)
                if name == "error":
                    content = evt.get("content", "").lower()
                    labels = [
                        k
                        for k in [
                            "401",
                            "403",
                            "invalid",
                            "timeout",
                            "rate",
                            "model",
                            "permission",
                            "cli",
                            "provider",
                            "failed",
                            "trust",
                            "workspace",
                            "llm",
                            "api key",
                        ]
                        if k in content
                    ]
                    signal("error", categories=labels)
                elif name in ("tool_call", "tool_result"):
                    tool = evt.get("tool", "")
                    guard(
                        tool
                        in {
                            "Read",
                            "Edit",
                            "paired_read_file",
                            "paired_write_file",
                            "claude_code",
                        },
                        "tool_scope",
                    )
                    signal(name, tool=tool)
                elif name in ("session", "token", "thinking", "done"):
                    signal(name)
        guard(
            ended and "done" in seen and "error" not in seen and "tool_call" in seen,
            "incomplete_stream",
        )
        signal("stream_complete")
        await agent.ws.close()
        await pumping
    finally:
        if agent.ws:
            await agent.ws.close()
        server.should_exit = True
        await serving
        sock.close()


def execute(mode, workspace):
    # The upstream chat history may retain SQLite handles until process exit.
    # The parent owns the home and removes it only after that exit.
    workspace = Path(workspace).resolve(strict=True)
    with tempfile.TemporaryDirectory(prefix="hxd-") as home:
        return subprocess.run(
            [
                sys.executable,
                str(Path(__file__).resolve()),
                "--worker",
                mode,
                str(workspace),
            ],
            cwd=home,
            env=dict(os.environ, HOME=home, USERPROFILE=home),
            check=False,
        ).returncode


def worker(mode, workspace, prompt):
    try:
        with contextlib.redirect_stdout(sys.stderr):
            asyncio.run(run(Path.cwd(), mode, workspace, prompt))
    except Exception as exc:  # noqa: BLE001 - never pass raw provider errors to the parent
        import traceback

        signal(
            "failure",
            error=type(exc).__name__,
            at=[
                f.name + ":" + str(f.lineno)
                for f in traceback.extract_tb(exc.__traceback__)[-4:]
            ],
        )
        raise SystemExit(1)


if __name__ == "__main__":
    os.umask(0o077)
    logging.disable(logging.CRITICAL)
    warnings.filterwarnings("ignore")
    if len(sys.argv) == 4 and sys.argv[1] == "--worker":
        worker(sys.argv[2], Path(sys.argv[3]), sys.stdin.read())
    else:
        raise SystemExit(execute(sys.argv[1], sys.argv[2]))
