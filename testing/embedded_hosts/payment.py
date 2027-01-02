"""Separate a lost tool reply from a subsequent model failure in Agno #10366."""

import json
import sqlite3
import threading
from contextlib import closing, contextmanager
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4

import httpx
from agno.agent import Agent
from agno.models.openai.like import OpenAILike
from hexagon import EffectStore
from invoice_retry import Model


class Completion(Model):
    def respond(self, status, value):
        if status == 500 and (not self.server.fail or self.server.calls > 2):
            return super().respond(
                200,
                {
                    "id": "end",
                    "object": "chat.completion",
                    "model": "script",
                    "created": 1,
                    "choices": [
                        {
                            "index": 0,
                            "message": {"role": "assistant", "content": "End"},
                            "finish_reason": "stop",
                        }
                    ],
                },
            )
        return super().respond(status, value)


class Bank(BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_POST(self):
        row = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert row["cents"] == 2500
        row.update(
            reply=str(uuid4()),
            receipt_id=str(uuid4()),
            stop_id=str(uuid4()),
            outcome="applied",
        )
        with closing(sqlite3.connect(self.server.path)) as db, db:
            index = db.execute(
                "INSERT INTO payments VALUES (?)", (json.dumps(row),)
            ).lastrowid
        if index == 1:
            self.after_commit()
            self.close_connection = True
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(row["reply"].encode())

    def after_commit(self):
        """Allow the async trial to hold the socket after the first commit."""


@contextmanager
def serve(handler):
    with HTTPServer(("127.0.0.1", 0), handler) as server:
        thread = threading.Thread(
            target=server.serve_forever, args=(0.05,), daemon=True
        )
        thread.start()
        try:
            yield server
        finally:
            server.shutdown()
            thread.join()


def trial(fail, guarded):
    with (
        TemporaryDirectory() as tmp,
        serve(Bank) as bank,
        serve(Completion) as model,
        httpx.Client(trust_env=False, timeout=5) as transport,
    ):
        bank.path = Path(tmp) / "payments.db"
        model.calls, model.answers, model.exhaust, model.fail = 0, [], False, fail
        with closing(sqlite3.connect(bank.path)) as db:
            db.execute("CREATE TABLE payments(data TEXT)")

        def rows():
            with closing(sqlite3.connect(bank.path)) as db:
                return [
                    json.loads(row[0])
                    for row in db.execute("SELECT data FROM payments ORDER BY rowid")
                ]

        def lookup(grant):
            found = [
                row
                for row in rows()
                if row["generation"] == grant["generation"] and row["cents"] == 2500
            ]
            return found[0] if len(found) == 1 else None

        job = EffectStore.sqlite(bank.path.parent / "guard.db") if guarded else None
        invocations = []

        def charge_card(cents: int) -> str:
            """Charge the approved invoice."""
            invocations.append(cents)
            if cents != 2500:
                raise ValueError("changed invoice")

            def write(grant):
                return (
                    transport.post(
                        f"http://127.0.0.1:{bank.server_port}/",
                        json=dict(grant, cents=cents),
                    )
                    .raise_for_status()
                    .text
                )

            if job is None:
                return write({})
            result = job.execute(
                "charge",
                intent="invoice_v1",
                authorize=lambda: len(invocations) == 1,
                execute=write,
                lookup=lookup,
            )
            if result["outcome"] != "applied":
                raise RuntimeError("hold")
            return result["reply"]

        agent = Agent(
            model=OpenAILike(
                id="script",
                api_key="unused",
                max_retries=0,
                http_client=transport,
                base_url=f"http://127.0.0.1:{model.server_port}/v1",
            ),
            retries=1,
            delay_between_retries=0,
            tools=[charge_card],
            telemetry=False,
        )
        answer = agent.run("Pay the approved invoice.")
        saved = rows()
        assert answer.status.name == "completed" and answer.content == "End"
        assert len(invocations) == 1 + int(fail) and model.calls == 2 * len(invocations)
        assert len(saved) == 1 + int(fail and not guarded)
        assert "disconnect" in model.answers[0][1].lower(), model.answers[0]
        if fail:
            assert model.answers[1][1] == saved[-1]["reply"]
        if guarded:
            job.close()
            guard = EffectStore.sqlite(bank.path.parent / "guard.db")

            def never(*_):
                raise AssertionError("unexpected payment")

            result = guard.execute(
                "charge", intent="invoice_v1", execute=never, lookup=lookup
            )
            assert result["reply"] == saved[0]["reply"]
            guard.close()
        print(
            f"tool EOF, model 500={fail}, protected={guarded}, tool calls={len(invocations)}, payments={len(saved)}"
        )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("enable assertions")
    for failure in (False, True):
        for protected in (False, True):
            trial(failure, protected)
