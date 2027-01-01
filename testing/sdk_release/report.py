"""Read-only release coordination, channel checks and GitHub job summary."""

import argparse
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

from consumer import npm_archive
from release_files import (
    ASSET_HOSTS, GITHUB, NAME, NPM, SOURCE, VERSION, WHEEL,
    checked, fetch, github_manifest, pypi_files,
)

REPO = "NexusFox88/Hexagon"
TAG = "sdk-v" + VERSION
CHANNELS = ("publish-sdk.yml", "publish-npm.yml")


def api(path):
    return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{path}"]))


def stable(releases):
    tags = [r["tag_name"] for r in releases if not r["draft"] and not r["prerelease"]
            and re.fullmatch(r"sdk-v(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", r["tag_name"])]
    if not tags:
        raise ValueError("no stable SDK release")
    return max(tags, key=lambda tag: tuple(map(int, tag[5:].split("."))))


def github():
    latest = stable(api("releases?per_page=100"))
    if latest != TAG:
        raise ValueError(f"latest GitHub SDK is {latest}, expected {TAG}")
    release = api("releases/tags/" + TAG)
    expected = github_manifest()
    assets = {a["name"]: a for a in release["assets"]}
    if set(assets) != set(expected) or release["draft"] or release["prerelease"]:
        raise ValueError("unexpected GitHub release inventory")
    for name in expected:
        data = checked(fetch(f"{GITHUB}/{name}", ASSET_HOSTS), name, expected)
        if len(data) != assets[name]["size"]:
            raise ValueError("GitHub asset size mismatch")
    return f"[{TAG}]({release['html_url']}) / 3 verified files"


def pypi():
    latest = json.loads(fetch(f"https://pypi.org/pypi/{NAME}/json", {"pypi.org"}))["info"]
    if latest["name"] != NAME or latest["version"] != VERSION or latest.get("yanked"):
        raise ValueError(f"PyPI default is {latest.get('version')}, expected {VERSION}")
    files = pypi_files()
    missing = {WHEEL, SOURCE} - files.keys()
    if missing:
        raise ValueError("missing " + ", ".join(sorted(missing)))
    for name, url in files.items():
        checked(fetch(url, {"files.pythonhosted.org"}), name, github_manifest())
    return f"[{VERSION}](https://pypi.org/project/{NAME}/{VERSION}/) / wheel and sdist verified"


def npm():
    latest = json.loads(fetch("https://registry.npmjs.org/@hexagon_ai%2Fsdk/latest",
                              {"registry.npmjs.org"}))
    if latest["name"] != NPM or latest["version"] != VERSION or latest.get("deprecated"):
        raise ValueError(f"npm latest is {latest.get('version')}, expected {VERSION}")
    npm_archive()
    return f"[{VERSION}](https://www.npmjs.com/package/{NPM}/v/{VERSION}) / integrity and tar verified"


def matching(runs, sha, tag):
    return {workflow: max((r for r in runs if r["head_sha"] == sha and r["event"] == "release"
                           and r["head_branch"] == tag
                           and r["path"] == ".github/workflows/" + workflow),
                          key=lambda r: r["id"], default=None)
            for workflow in CHANNELS}


def wait_for_publishers(sha, tag, attempts=61):
    if tag != TAG or not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("release identity does not match checkout")
    for attempt in range(attempts):
        if attempt:
            time.sleep(15)
        runs = api(f"actions/runs?event=release&head_sha={sha}&per_page=100")["workflow_runs"]
        jobs = matching(runs, sha, tag)
        if all(run and run["status"] == "completed" for run in jobs.values()):
            break
    return jobs


def summary(line):
    print(line, flush=True)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as out:
            print(line, file=out)


def report(wait=False):
    failed = False
    summary(f"## SDK {VERSION} release checks\n\n| Channel | Result | Details |\n| --- | --- | --- |")
    if wait:
        jobs = wait_for_publishers(os.environ["GITHUB_SHA"], os.environ["GITHUB_REF_NAME"])
        for name, run in jobs.items():
            result = (run["conclusion"] or run["status"]) if run else "missing"
            failed |= result != "success"
            link = f"[Run {run['id']}]({run['html_url']})" if run else "No matching release run"
            if run and result != "success":
                steps = api(f"actions/runs/{run['id']}/jobs")["jobs"]
                errors = [s["name"] for job in steps for s in job.get("steps", [])
                          if s["conclusion"] == "failure"]
                if errors:
                    link += " / " + ", ".join(errors)
            summary(f"| {name} | {result} | {link} |")
    for name, check in (("GitHub", github), ("PyPI", pypi), ("npm", npm)):
        try:
            detail = check()
            summary(f"| {name} | verified | {detail} |")
        except Exception as error:
            failed = True
            reason = str(error).splitlines()[0][:180].replace("|", "/")
            summary(f"| {name} | failed | {reason} |")
    return not failed


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--wait", action="store_true")
    sys.exit(0 if report(parser.parse_args().wait) else 1)
