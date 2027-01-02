"""Check SDK artifacts without extracting or executing their contents."""

import hashlib
import json
import re
import sys
import tarfile
import zipfile
from email.parser import BytesParser
from pathlib import Path

root = Path(sys.argv[2]) if __name__ == "__main__" and len(sys.argv) == 3 else Path(__file__).resolve().parents[2]
node = root / "sdk/typescript"
python = root / "sdk/python"
package = json.loads((node / "package.json").read_bytes())
version = package["version"]
prefix = f"hexagon_agent_sdk-{version}"
info = f"{prefix}.dist-info/"
egg = "hexagon_agent_sdk.egg-info/"
license_text = (root / "LICENSE").read_bytes()
sensitive = re.compile(
    rb"-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:ghp_|github_pat_|sk_live_|pypi-|npm_)[A-Za-z0-9_]{24,}|/Users/|/home/runner/"
)


def check(ok, message):
    if not ok:
        raise ValueError(message)


def inspect(path):
    result = {}
    with tarfile.open(path) as archive:
        for item in archive:
            if item.isdir():
                continue
            check(item.isfile() and item.name not in result, item.name)
            result[item.name] = archive.extractfile(item).read()
    return result


def compare(actual, expected):
    check(
        actual.keys() == expected.keys(),
        f"unexpected inventory {actual.keys() ^ expected.keys()}",
    )
    for path, data in actual.items():
        check(not sensitive.search(data), f"check {path} for private content")
        if expected[path] is not None:
            check(data == expected[path], "content mismatch " + path)


def main(folder):
    wheel = folder / f"{prefix}-py3-none-any.whl"
    source = folder / f"{prefix}.tar.gz"
    js = folder / f"hexagon-agent-sdk-{version}.tgz"
    check(set(folder.iterdir()) == {wheel, source, js}, "unexpected artifacts")
    modules = {
        "hexagon/" + f.name: f.read_bytes() for f in (python / "hexagon").glob("*.py")
    }
    with zipfile.ZipFile(wheel) as z:
        check(len(set(z.namelist())) == len(z.namelist()), "duplicate wheel entry")
        w = {name: z.read(name) for name in z.namelist()}
    compare(
        w,
        {
            **modules,
            info + "licenses/LICENSE": license_text,
            **{
                info + m: None for m in ["RECORD", "WHEEL", "METADATA", "top_level.txt"]
            },
        },
    )
    src = inspect(source)
    sdist = {
        **modules,
        "LICENSE": license_text,
        "README.md": (python / "README.md").read_bytes(),
        "pyproject.toml": (python / "pyproject.toml").read_bytes(),
        "PKG-INFO": None,
        "setup.cfg": None,
        **{
            egg + m: None
            for m in [
                "PKG-INFO",
                "SOURCES.txt",
                "dependency_links.txt",
                "top_level.txt",
            ]
        },
    }
    compare(src, {prefix + "/" + k: v for k, v in sdist.items()})
    for metadata in (w[info + "METADATA"], src[prefix + "/PKG-INFO"]):
        fields = BytesParser().parsebytes(metadata)
        check(
            fields["Name"] == "hexagon-agent-sdk"
            and fields["Version"] == version
            and fields["Author"] == "Mikhail"
            and fields["License-Expression"] == "Apache-2.0"
            and not fields["Requires-Dist"],
            "Python metadata mismatch",
        )
    n = inspect(js)
    dist = {
        f"package/dist/{name}.{suffix}": (
            node / "dist" / f"{name}.{suffix}"
        ).read_bytes()
        for name in ("index", "agent", "external", "local", "mobile", "operation", "workspace", "embedded", "observer", "observer-worker")
        for suffix in ("js", "d.ts")
    }
    compare(
        n,
        {
            **dist,
            "package/package.json": None,
            "package/README.md": (node / "README.md").read_bytes(),
            "package/LICENSE": license_text,
        },
    )
    check(
        json.loads(n["package/package.json"]) == package
        and package["name"] == "hexagon-agent-sdk"
        and package["author"] == "Mikhail"
        and package["license"] == "Apache-2.0"
        and all(
            not package.get(key)
            for key in ["dependencies", "optionalDependencies", "bundledDependencies"]
        )
        and set(package["scripts"]) == {"prepack", "build"},
        "npm metadata mismatch",
    )
    for path in (js, wheel, source):
        print(hashlib.sha256(path.read_bytes()).hexdigest(), "", path.name)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
