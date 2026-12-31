"""Verify public SDK bytes before installing them into a disposable consumer."""

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
VERSION = "0.3.0"
NAME = "hexagon-agent-sdk"
WHEEL = f"hexagon_agent_sdk-{VERSION}-py3-none-any.whl"
SOURCE = f"hexagon_agent_sdk-{VERSION}.tar.gz"
NODE = f"{NAME}-{VERSION}.tgz"


def fetch(url, hosts):
    def allowed(location):
        parts = urlsplit(location)
        if parts.scheme != "https" or parts.hostname not in hosts:
            raise ValueError("unexpected SDK host")

    class Redirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            allowed(newurl)
            return super().redirect_request(req, fp, code, msg, headers, newurl)

    allowed(url)
    with urllib.request.build_opener(Redirect).open(url, timeout=60) as response:
        data = response.read(2_000_001)
        if len(data) > 2_000_000:
            raise ValueError("unexpected SDK response size")
        return data


def registry_files():
    indexes = {
        "PyPI": f"https://pypi.org/pypi/{NAME}/{VERSION}/json",
        "npm": f"https://registry.npmjs.org/{NAME}/{VERSION}",
    }
    records = {}
    for registry, url in indexes.items():
        try:
            records[registry] = json.loads(fetch(url, {urlsplit(url).hostname}))
        except urllib.error.HTTPError as exc:
            if exc.code != 404:
                raise
            print(
                f"{registry} has no public {NAME} {VERSION} (HTTP 404)", file=sys.stderr
            )
    if len(records) != len(indexes):
        raise SystemExit("Public registry verification incomplete")
    python, node = records["PyPI"], records["npm"]
    for package in (python["info"], node):
        if package.get("version") != VERSION or package.get("name") != NAME:
            raise ValueError("unexpected SDK version or name")
    if sorted(entry["filename"] for entry in python["urls"]) != sorted([WHEEL, SOURCE]):
        raise ValueError("unexpected PyPI files")
    for entry in python["urls"]:
        if entry.get("yanked"):
            raise ValueError("yanked release")
        yield entry["filename"], entry["url"], {"files.pythonhosted.org"}
    yield NODE, node["dist"]["tarball"], {"registry.npmjs.org"}


def download(source, folder):
    manifest = HERE.parents[1] / "sdk" / "release" / f"{VERSION}.sha256"
    expected = {
        line.split()[1]: line.split()[0] for line in manifest.read_text().splitlines()
    }
    if set(expected) != {WHEEL, SOURCE, NODE}:
        raise ValueError("invalid manifest")
    if source == "github":
        base = f"https://github.com/NexusFox88/Hexagon/releases/download/sdk-v{VERSION}"
        hosts = {
            "github.com",
            "release-assets.githubusercontent.com",
            "objects.githubusercontent.com",
        }
        files = [(name, f"{base}/{name}", hosts) for name in expected]
    else:
        files = registry_files()
    for name, url, hosts in files:
        content = fetch(url, hosts)
        if hashlib.sha256(content).hexdigest() != expected.pop(name):
            raise ValueError(f"unreviewed release file {name}")
        (folder / name).write_bytes(content)
        print(f"Verified {name}", flush=True)
    if expected:
        raise ValueError("missing release files")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", choices=["github", "registries"])
    parser.add_argument(
        "--bundle", type=Path, help="Built server with production dependencies"
    )
    args = parser.parse_args()
    bundle = args.bundle.resolve(strict=True) if args.bundle else None
    with tempfile.TemporaryDirectory(prefix="hexagon-consumer-") as tmp:
        root = Path(tmp)
        download(args.source, root)
        env = {
            k: v for k, v in os.environ.items() if k not in {"PYTHONPATH", "NODE_PATH"}
        }
        env.update(PIP_CONFIG_FILE=os.devnull, npm_config_userconfig=os.devnull)

        def run(*cmd):
            subprocess.run(cmd, check=True, cwd=root, env=env)

        run(sys.executable, "-I", "-m", "venv", "env")
        python = (
            root / "env" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
        )
        run(
            python,
            "-I",
            "-m",
            "pip",
            "install",
            "--no-index",
            "--no-deps",
            root / WHEEL,
        )
        (root / "package.json").write_text(
            '{"name":"reader","private":true,"type":"module"}'
        )
        run(
            shutil.which("npm"),
            "install",
            "--offline",
            "--no-audit",
            "--no-fund",
            "--ignore-scripts",
            "--cache",
            root / "cache",
            root / NODE,
        )
        run(
            python,
            "-I",
            "-c",
            "from hexagon import Hexagon; assert callable(Hexagon.track)",
        )
        run(
            "node",
            "--input-type=module",
            "-e",
            "import { Hexagon } from 'hexagon-agent-sdk';"
            "import { mobileTimeline } from 'hexagon-agent-sdk/mobile';"
            "if (!Hexagon.prototype.track || !mobileTimeline) process.exit(1);",
        )
        print("Installed both SDKs in a clean project", flush=True)
        if bundle:
            for name in ("recover.py", "observe.mjs"):
                shutil.copyfile(HERE / name, root / name)
            run(python, "-I", "recover.py", bundle)


if __name__ == "__main__":
    main()
