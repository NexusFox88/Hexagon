"""Stage only missing reviewed Python files. Reconcile ambiguous uploads by reading."""

import argparse
import time
import urllib.error
from pathlib import Path

from release_files import (
    ASSET_HOSTS, GITHUB, SOURCE, VERSION, WHEEL, checked, fetch, github_manifest, pypi_files,
)


def stage(destination=None):
    existing = pypi_files()
    missing = [name for name in (WHEEL, SOURCE) if name not in existing]
    if destination is not None and missing:
        expected = github_manifest()
        contents = {
            name: checked(fetch(f"{GITHUB}/{name}", ASSET_HOSTS), name, expected)
            for name in missing
        }
        destination.mkdir()
        for name, data in contents.items():
            (destination / name).write_bytes(data)
    return missing


def reconcile():
    for delay in (0, 2, 4, 8, 16, 30, 30, 30, 30):
        time.sleep(delay)
        try:
            if not stage():
                return
        except urllib.error.HTTPError as exc:
            if exc.code != 429 and exc.code < 500:
                raise
        except (urllib.error.URLError, TimeoutError):
            pass
    raise SystemExit("PyPI verification incomplete. Recheck the public files before retrying.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--stage", type=Path)
    group.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    if args.verify:
        reconcile()
        print(f"Verified both PyPI digests for {VERSION}")
    else:
        missing = stage(args.stage)
        print("missing=" + ",".join(missing))
