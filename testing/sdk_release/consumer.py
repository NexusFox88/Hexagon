"""Verify public SDK bytes before installing them into a disposable consumer."""

import argparse
import base64
import gzip
import io
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from release_files import (
    ASSET_HOSTS, GITHUB, NAME, NODE, NPM, SCOPED, SOURCE, VERSION, WHEEL,
    checked, fetch, github_manifest, manifest, pypi_files,
)

HERE = Path(__file__).resolve().parent


def npm_archive():
    record = json.loads(fetch(
        f"https://registry.npmjs.org/@hexagon_ai%2Fsdk/{VERSION}", {"registry.npmjs.org"}
    ))
    if record["name"] != NPM or record["version"] != VERSION:
        raise ValueError("unexpected npm package")
    dist = record["dist"]
    data = fetch(dist["tarball"], {"registry.npmjs.org"})
    if dist["integrity"] != "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode():
        raise ValueError("npm integrity mismatch")
    # gzip headers can vary between the macOS and Linux packers.
    tar = SCOPED[:-4] + ".tar"
    expected = manifest(f"npm-{VERSION}.tar.sha256", [tar])
    with gzip.GzipFile(fileobj=io.BytesIO(data)) as archive:
        checked(archive.read(16_777_217), tar, expected)
    return data


def download(source, folder):
    expected = github_manifest()
    python = {}
    if source in ("registries", "pypi"):
        python = pypi_files()
        if set(python) != {WHEEL, SOURCE}:
            raise ValueError("incomplete PyPI release")
    scoped = source in ("registries", "npm")
    for name in (WHEEL, SOURCE, NODE):
        if name == NODE and scoped:
            name, content = SCOPED, npm_archive()
        else:
            if name in python:
                content = fetch(python[name], {"files.pythonhosted.org"})
            else:
                content = fetch(f"{GITHUB}/{name}", ASSET_HOSTS)
            checked(content, name, expected)
        (folder / name).write_bytes(content)
        print(f"Verified {name}", flush=True)
    return (NPM, SCOPED) if scoped else (NAME, NODE)


def verify_installs(root):
    installed = json.loads((root / "installed.json").read_bytes())["install"]
    lock = json.loads((root / "package-lock.json").read_bytes())["packages"]
    if len(installed) != 1 or installed[0]["metadata"]["version"] != VERSION:
        raise ValueError("unexpected Python installation")
    download = installed[0]["download_info"]
    if download["archive_info"]["hashes"]["sha256"] != github_manifest()[WHEEL]:
        raise ValueError("pip resolved a different wheel")
    key = "node_modules/" + NPM
    if set(lock) != {"", key} or lock[key]["version"] != VERSION:
        raise ValueError("unexpected npm installation")
    sri = base64.b64encode(hashlib.sha512((root / SCOPED).read_bytes()).digest()).decode()
    if lock[key]["integrity"] != "sha512-" + sri:
        raise ValueError("npm resolved a different archive")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", choices=["github", "npm", "pypi", "registries", "candidate", "scoped"])
    parser.add_argument(
        "--bundle", type=Path, help="Built server with production dependencies"
    )
    parser.add_argument("--archives", type=Path, help="Local SDK assets built or verified in this job")
    args = parser.parse_args()
    if (args.source in ("candidate", "scoped")) != bool(args.archives):
        parser.error("only candidate and scoped require --archives")
    bundle = args.bundle.resolve(strict=True) if args.bundle else None
    with tempfile.TemporaryDirectory(prefix="hexagon-consumer-") as tmp:
        root = Path(tmp)
        if args.archives:
            package, archive = (NPM, SCOPED) if args.source == "scoped" else (NAME, NODE)
            for name in (WHEEL, archive):
                shutil.copyfile(args.archives / name, root / name)
        else:
            package, archive = download(args.source, root)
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
        (root / "package.json").write_text(
            '{"name":"reader","private":true,"type":"module"}'
        )
        pip = [python, "-I", "-m", "pip", "--isolated", "install", "--no-deps"]
        npm = [shutil.which("npm"), "install", "--no-audit", "--no-fund",
               "--ignore-scripts", "--cache", root / "cache"]
        if args.source == "registries":
            # Resolve the defaults like a new user, then check the actual bytes before import.
            run(*pip, "--no-cache-dir", "--disable-pip-version-check", "--only-binary=:all:",
                "--index-url", "https://pypi.org/simple", "--report", "installed.json", NAME)
            run(*npm, "--registry=https://registry.npmjs.org/", NPM)
            verify_installs(root)
            print(f"Verified both default registry installs at {VERSION}", flush=True)
        else:
            run(*pip, "--no-index", root / WHEEL)
            run(*npm, "--offline", root / archive)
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
            f"import {{ Hexagon }} from '{package}';"
            f"import {{ mobileTimeline }} from '{package}/mobile';"
            "if (!Hexagon.prototype.track || !mobileTimeline) process.exit(1);",
        )
        print("Installed both SDKs in a clean project", flush=True)
        shutil.copyfile(HERE / "embedded_check.py", root / "embedded_check.py")
        check = (HERE / "embedded_check.mjs").read_text()
        (root / "embedded_check.mjs").write_text(check.replace(NAME, package))
        run(python, "-I", "embedded_check.py")
        if bundle:
            for script in ("recover.py", "t07.py"):
                shutil.copyfile(HERE / script, root / script)
            shutil.copytree(HERE / "arb_recovery_lab", root / "arb_recovery_lab",
                            ignore=shutil.ignore_patterns("__pycache__"))
            observer = (HERE / "observe.mjs").read_text()
            (root / "observe.mjs").write_text(observer.replace(NAME, package))
            run(python, "-I", "recover.py", bundle)


if __name__ == "__main__":
    main()
