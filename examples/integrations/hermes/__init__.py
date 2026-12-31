"""Install in a trusted Hermes profile. The host must supply the assignment."""
from hermes_sdk import Plugin, ToolCall

plugin = Plugin()


def assignment(ctx):
    # The operator supplies this module in the same private package. No model arguments.
    from .binding import resolve

    if not ctx.session_id or not ctx.task_id:
        raise ValueError("Unbound session")
    return resolve(ctx.session_id, ctx.task_id)


@plugin.tool
def check_receipt(ctx: ToolCall) -> str:
    """Read the status of this task without dispatching any work."""
    try:
        operation, _, _, _ = assignment(ctx)
        result = operation.read()
        return result["state"] if result else "not_started"
    except Exception:
        return "unavailable"


@plugin.tool
def submit_check(ctx: ToolCall) -> str:
    """Request approval or use the current worker's one-time authorization."""
    try:
        operation, intent, generation, execute = assignment(ctx)
        return operation.perform(intent, execute, review={"generation": generation})["state"]
    except Exception:
        return "unconfirmed"
