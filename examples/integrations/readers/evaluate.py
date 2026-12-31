"""Run on redacted projections only. Never send prompts or results to a judge."""
from deepeval.models import DeepEvalBaseLLM
from deepeval.metrics import ToolCorrectnessMetric
from deepeval.test_case import LLMTestCase, ToolCall


class NoInference(DeepEvalBaseLLM):
    def load_model(self):
        return self

    def get_model_name(self):
        return "offline-assertions"

    def generate(self, *args, **kwargs):
        raise AssertionError("Inference disabled")

    async def a_generate(self, *args, **kwargs):
        raise AssertionError("Inference disabled")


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
    return ToolCorrectnessMetric(
        model=NoInference(), include_reason=False, async_mode=False,
        should_exact_match=True, should_consider_ordering=True
    ).measure(case) == 1.0
