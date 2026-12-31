"""Run on redacted projections only. Never send prompts or results to a judge."""
from deepeval.metrics import ToolCorrectnessMetric
from deepeval.test_case import LLMTestCase, ToolCall


def check(summary, expected):
    if summary["unconfirmed"]:
        return None
    names = summary["order"]
    if names != expected:
        return False
    if not names:
        return True
    case = LLMTestCase(
        input="Verify the call order",
        actual_output="Checked",
        tools_called=[ToolCall(name=name) for name in names],
        expected_tools=[ToolCall(name=name) for name in expected],
    )
    return ToolCorrectnessMetric(exact_match=True).measure(case) == 1.0
