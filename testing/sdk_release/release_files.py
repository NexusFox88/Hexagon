"""Shared SDK release identity and read-only artifact checks."""

import hashlib
import json
import re
import time
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
VERSION = json.loads((ROOT / "sdk/typescript/package.json").read_bytes())["version"]
if not re.fullmatch(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}", VERSION):
    raise ValueError("expected stable SDK version")
NAME = "hexagon-agent-sdk"
NPM = "@hexagon_ai/sdk"
WHEEL = f"hexagon_agent_sdk-{VERSION}-py3-none-any.whl"
SOURCE = f"hexagon_agent_sdk-{VERSION}.tar.gz"
NODE = f"{NAME}-{VERSION}.tgz"
SCOPED = f"hexagon_ai-sdk-{VERSION}.tgz"
GITHUB = f"https://github.com/NexusFox88/Hexagon/releases/download/sdk-v{VERSION}"
ASSET_HOSTS = {"github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"}


def manifest(filename, names):
    lines = (ROOT / "sdk/release" / filename).read_text().splitlines()
    expected = {}
    for line in lines:
        digest, name = line.split()
        if name in expected or not re.fullmatch("[a-f0-9]{64}", digest):
            raise ValueError("invalid SDK manifest")
        expected[name] = digest
    if set(expected) != set(names):
        raise ValueError("unexpected SDK manifest files")
    return expected


def github_manifest():
    return manifest(f"{VERSION}.sha256", [WHEEL, SOURCE, NODE])


def fetch(url, hosts):
    def allowed(location):
        parts = urlsplit(location)
        if parts.scheme != "https" or parts.netloc not in hosts:
            raise ValueError("unexpected SDK host")

    class Redirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            allowed(newurl)
            return super().redirect_request(req, fp, code, msg, headers, newurl)

    allowed(url)
    opener = urllib.request.build_opener(Redirect)
    for attempt in range(3):
        try:
            with opener.open(url, timeout=20) as response:
                data = response.read(2_000_001)
                if len(data) > 2_000_000:
                    raise ValueError("unexpected SDK response size")
                return data
        except urllib.error.HTTPError as exc:
            if attempt == 2 or (exc.code != 429 and exc.code < 500):
                raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)


def checked(data, name, expected):
    if hashlib.sha256(data).hexdigest() != expected[name]:
        raise ValueError(f"unreviewed release file {name}")
    return data


def pypi_files():
    """Only a version-specific 404 means absent. Fail closed on bad metadata."""
    try:
        raw = fetch(f"https://pypi.org/pypi/{NAME}/{VERSION}/json", {"pypi.org"})
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return {}
        raise
    result = json.loads(raw)
    info = result["info"]
    if info["name"] != NAME or info["version"] != VERSION or info.get("yanked"):
        raise ValueError("unexpected or yanked PyPI release")
    files = {}
    expected = github_manifest()
    for entry in result["urls"]:
        name = entry["filename"]
        if name not in (WHEEL, SOURCE) or name in files:
            raise ValueError("unexpected PyPI files")
        if entry.get("yanked"):
            raise ValueError(f"yanked PyPI file {name}")
        if entry["digests"]["sha256"] != expected[name]:
            raise ValueError(f"conflicting PyPI file {name}")
        if urlsplit(entry["url"]).netloc != "files.pythonhosted.org":
            raise ValueError("unexpected PyPI host")
        files[name] = entry["url"]
    if not files:
        raise ValueError("empty PyPI file inventory")
    return files
