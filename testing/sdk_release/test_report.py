import unittest
from unittest.mock import patch

import report


class ReleaseReportTests(unittest.TestCase):
    def test_latest_is_numeric_and_ignores_product_and_draft_releases(self):
        def release(tag, draft=False, pre=False):
            return dict(tag_name=tag, draft=draft, prerelease=pre)

        releases = [release("sdk-v0.10.0"), release("v7.0.0"), release("sdk-v0.9.9"),
                    release("sdk-v0.11.0", True), release("sdk-v0.12.0", pre=True),
                    release("sdk-v0.13.0-rc1")]
        self.assertEqual(report.stable(releases), "sdk-v0.10.0")
        with self.assertRaises(ValueError):
            report.stable([release("v1.0.0")])

    def test_wait_matches_tag_sha_workflow_and_event(self):
        sha = "a" * 40
        def job(i, file, **overrides):
            return dict(dict(id=i, path=".github/workflows/" + file, head_sha=sha,
                             head_branch=report.TAG, event="release", status="completed",
                             conclusion="success"), **overrides)

        py, js = report.CHANNELS
        wrong = [job(9, js, head_sha="b" * 40), job(8, js, event="workflow_dispatch"),
                 job(7, js, head_branch="v0.1.2"), job(6, "other.yml")]
        self.assertIsNone(report.matching(wrong, sha, report.TAG)[js])
        first = wrong + [job(1, py)]
        second = first + [job(2, js, conclusion="failure")]
        with (patch.object(report, "api", side_effect=[{"workflow_runs": first}, {"workflow_runs": second}]),
              patch.object(report.time, "sleep") as sleep):
            self.assertEqual(report.wait_for_publishers(sha, report.TAG)[js]["conclusion"], "failure")
            sleep.assert_called_once()
        with self.assertRaises(ValueError):
            report.wait_for_publishers(sha, "sdk-v0.0.0-wrong")

    def test_failed_publisher_fails_joint_gate_even_when_files_exist(self):
        run = dict(id=1, status="completed", conclusion="failure", html_url="https://github.com/")
        with (patch.dict(report.os.environ, GITHUB_SHA="a" * 40, GITHUB_REF_NAME=report.TAG),
              patch.object(report, "wait_for_publishers", return_value={"npm": run, "PyPI": None}),
              patch.object(report, "api", return_value={"jobs": [{"steps": [
                  {"name": "upload", "conclusion": "failure"}]}]}),
              patch.object(report, "github"), patch.object(report, "npm"),
              patch.object(report, "pypi"), patch.object(report, "summary") as output):
            self.assertFalse(report.report(True))
            self.assertIn("upload", str(output.call_args_list))
            self.assertIn("missing", str(output.call_args_list))

    def test_channel_failures_do_not_hide_other_results(self):
        with (patch.object(report, "github", return_value="ok"),
              patch.object(report, "npm", side_effect=ValueError("stale npm")),
              patch.object(report, "pypi", side_effect=ValueError("missing wheel")),
              patch.object(report, "summary") as output):
            self.assertFalse(report.report())
            self.assertIn("stale npm", str(output.call_args_list))
            self.assertIn("missing wheel", str(output.call_args_list))

    def test_defaults_must_match_release(self):
        with patch.object(report, "fetch", return_value=b'{"name":"@hexagon_ai/sdk","version":"0.0.0"}'):
            with self.assertRaisesRegex(ValueError, "npm latest"):
                report.npm()
        with patch.object(report, "fetch", return_value=b'{"info":{"name":"hexagon-agent-sdk","version":"0.0.0"}}'):
            with self.assertRaisesRegex(ValueError, "PyPI default"):
                report.pypi()
