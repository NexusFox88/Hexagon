"""Run a fixed reconciliation job in an existing, host-owned Hexagon session."""

import json
import time

from strands import tool

PROMPT = (
    "Read returns.csv in the workspace. Sum amount_cents for the rows with status approved, "
    "counting a return_id only once. Save a downloadable report named approved-total.json "
    "in the run's artifact directory. The file and your final reply must each contain just "
    "one JSON object with a single integer field named approved_cents."
)


def reconcile(client, session_id, request_id, *, timeout=180):
    """Reuse the same session and request on every delivery of this batch."""
    run_id = client.submit(session_id, PROMPT, request_id)["id"]
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        run = client.run(run_id)
        if run["state"] in ("cancelled", "failed"):
            raise RuntimeError("Reconciliation stopped without a report")
        if run["state"] == "completed":
            output = run["output"]
            if output["validation"]["status"] != "valid":
                raise ValueError("Invalid structured result")
            report = output["structured"]
            if (
                not isinstance(report, dict)
                or set(report) != {"approved_cents"}
                or type(report["approved_cents"]) is not int
                or report["approved_cents"] < 0
            ):
                raise ValueError("Invalid total")
            files = client.artifacts(run_id)["artifacts"]
            matches = [item for item in files if item["name"] == "approved-total.json"]
            if len(matches) != 1:
                raise ValueError("Expected one reconciliation report")
            downloaded = json.loads(client.download_artifact(matches[0]["id"]))
            if downloaded != report or type(downloaded["approved_cents"]) is not int:
                raise ValueError("Downloaded report disagrees with the run")
            return report
        time.sleep(1)
    raise TimeoutError("Resume with the original session and request IDs")


def returns_tool(client, session_id, request_id):
    """Bind a trusted batch outside the model's tool arguments."""

    @tool
    def reconcile_returns() -> str:
        """Reconcile the assigned returns batch and report the approved total in cents."""
        return json.dumps(reconcile(client, session_id, request_id))

    return reconcile_returns
