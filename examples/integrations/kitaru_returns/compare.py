"""Compare two refund instructions on a synthetic batch, one fresh session per arm."""

import time
from uuid import UUID

from kitaru.api_models.v1.evaluation import EvaluationListParams, EvaluationResult
from kitaru.api_models.v1.session import SessionCreateRequest, SessionEvaluationsRequest
from kitaru.api_models.v1.session_node import SessionIngestRequest
from kitaru.task.evaluator import SessionView, call_evaluator

PROMPTS = {
    "baseline": "Add the amounts of every approved row, including repeated rows.",
    "candidate": "Sum approved refunds, counting each return_id once.",
}
CASES = {
    "duplicate": (
        "R1,2400,approved\nR1,2400,approved\nR2,1500,pending\nR3,875,approved\nR4,555,denied\n",
        3275,
    ),
    "distinct": ("R5,950,approved\nR6,950,approved\nR7,500,pending\n", 1900),
}
SCHEMA = {
    "type": "object",
    "required": ["approved_cents"],
    "additionalProperties": False,
    "properties": {"approved_cents": {"type": "integer", "minimum": 0}},
}


def inputs(case, arm):
    return {
        "instruction": PROMPTS[arm]
        + " Use the CSV below. Return only a JSON object with one integer field, approved_cents.",
        "csv": "return_id,amount_cents,status\n" + CASES[case][0],
    }


def run_once(client, session_id, request_id, case, arm, timeout=180):
    """Use the same saved session and request after a lost acknowledgement."""
    data = inputs(case, arm)
    receipt = client.submit(
        session_id, data["instruction"] + "\n" + data["csv"], request_id
    )
    run_id = receipt["id"]
    deadline = time.monotonic() + timeout
    while True:
        run = client.run(run_id)
        if run["id"] != run_id or run["session_id"] != session_id:
            raise ValueError("Run does not belong to this session")
        if run["state"] in ("failed", "cancelled"):
            raise RuntimeError(run["state"])
        if run["state"] == "completed":
            if run["output"]["validation"]["status"] != "valid":
                raise ValueError("Invalid structured result")
            return run_id, run["output"]["structured"]
        if time.monotonic() >= deadline:
            raise TimeoutError(run_id)
        time.sleep(1)


def grade(view, expected):
    cents = view.session.outputs["approved_cents"]
    ok = type(cents) is int and cents == expected
    return EvaluationResult(
        name="approved-total-v1",
        score=float(ok),
        passed=ok,
        explanation=f"Expected {expected} cents, got {cents}.",
    )


async def record(client, agent_id: UUID, case, arm, run_id, output):
    """Store a completed run and score the persisted output with Kitaru's evaluator."""
    data = inputs(case, arm)
    session = SessionCreateRequest(
        agent_id=agent_id,
        origin="imported",
        status="completed",
        name=f"{case}-{arm}",
        inputs=data,
        outputs=output,
        imported_from="hexagon",
        external_id=run_id,
        metadata={"case": case, "arm": arm},
    )
    saved = await client.sessions.ingest(
        SessionIngestRequest(session=session, nodes=[]),
        idempotency_key=f"refunds-{run_id}",
    )
    detail = await client.sessions.get(saved.id)
    if (
        detail.agent_id != agent_id
        or detail.external_id != run_id
        or detail.inputs != data
        or detail.outputs != output
        or detail.metadata != session.metadata
    ):
        raise ValueError("Stored result does not match this comparison")
    scores = await call_evaluator(
        "refunds",
        grade,
        SessionView(session=detail, nodes=[]),
        {"expected": CASES[case][1]},
    )
    (score,) = scores
    params = EvaluationListParams(
        filter={"field": "session_id", "op": "eq", "value": str(saved.id)}
    )
    found = [
        item
        async for item in client.evaluations.iter(params)
        if item.name == score.name
    ]
    if not found:
        found = await client.sessions.create_evaluations(
            saved.id, SessionEvaluationsRequest(evaluations=scores)
        )
    (stored,) = found
    check = await client.evaluations.get(stored.id)
    if (
        check.session_id != saved.id
        or check.name != score.name
        or check.score != score.score
        or check.passed != score.passed
        or check.explanation != score.explanation
    ):
        raise ValueError("Unexpected score for this session")
    return saved.id, check.id, check.passed


def cancel_run(client, session_id, run_id):
    """Only cancel a known Run in the authorized session. Re-read after the request."""
    current = client.run(run_id)
    if (current["id"], current["session_id"]) != (run_id, session_id):
        raise ValueError("Run does not belong to this session")
    if current["state"] not in ("completed", "failed", "cancelled"):
        client.cancel(run_id)
        current = client.run(run_id)
    return current["state"]


async def main():
    import argparse
    import asyncio

    from hexagon import Hexagon
    from kitaru.client.api_client import KitaruAPIClient

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", choices=CASES)
    parser.add_argument("arm", choices=PROMPTS)
    parser.add_argument("--session", required=True)
    parser.add_argument("--request", required=True)
    parser.add_argument("--agent", type=UUID, required=True)
    parser.add_argument("--cancel", metavar="RUN_ID")
    args = parser.parse_args()
    plane = Hexagon.local()
    if args.cancel:
        print(cancel_run(plane, args.session, args.cancel))
        return
    async with KitaruAPIClient() as kitaru:
        await kitaru.agents.get(args.agent)
        try:
            run_id, output = await asyncio.to_thread(
                run_once, plane, args.session, args.request, args.case, args.arm
            )
        except TimeoutError as error:
            raise SystemExit(
                f"Polling stopped. Check the original Run before taking action: {error}"
            ) from error
        _, _, passed = await record(
            kitaru, args.agent, args.case, args.arm, run_id, output
        )
        print(
            args.case, args.arm, output["approved_cents"], "pass" if passed else "fail"
        )


if __name__ == "__main__":
    import asyncio

    asyncio.run(main())
