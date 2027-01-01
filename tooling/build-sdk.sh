#!/usr/bin/env bash
# Produce candidates in a new directory. Never write to the approval manifests.
set -euo pipefail
umask 022
version=$(node tooling/npm-sync.mjs version)
out=${1:-.local/sdk-$version}
mkdir -p "$(dirname "$out")"
mkdir "$out"
out=$(cd "$out" && pwd)
mkdir "$out/files"
mkdir -p .local
work=$(mktemp -d "$PWD/.local/sdk-build.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
git ls-files -z -- sdk/typescript sdk/python LICENSE | tar -cf - --null -T - | tar -xf - -C "$work"
find "$work" -type f -exec chmod 644 {} +
node node_modules/typescript/bin/tsc -p "$work/sdk/typescript"
(cd "$work/sdk/typescript" && npm pack --ignore-scripts --pack-destination "$out/files" --silent)
python3 -m venv "$work/env"
py="$work/env/bin/python"
"$py" -m pip --disable-pip-version-check install -q --index-url https://pypi.org/simple build==1.3.0 setuptools==80.9.0 wheel==0.45.1 packaging==25.0
export SOURCE_DATE_EPOCH=946684800
"$py" -m build --no-isolation --sdist --wheel --outdir "$out/files" "$work/sdk/python"
# Remove local uid, gid, timestamps and filesystem ordering from the sdist.
"$py" - "$out/files/hexagon_agent_sdk-$version.tar.gz" "$out/files/hexagon-agent-sdk-$version.tgz" <<'PY'
import gzip, io, sys, tarfile
from pathlib import Path

# npm uses the platform Node compressor. Keep its tar stream, then use
# the same compressor as the Python source archive on both CI and macOS.
node = Path(sys.argv[2])
tar = gzip.decompress(node.read_bytes())
with node.open('wb') as output:
    with gzip.GzipFile(filename='', mode='wb', fileobj=output, mtime=0) as compressed:
        compressed.write(tar)
path = Path(sys.argv[1])
with tarfile.open(fileobj=io.BytesIO(path.read_bytes())) as src, path.open('wb') as output:
    with gzip.GzipFile(filename='', mode='wb', fileobj=output, mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode='w|') as dest:
            for entry in sorted(src, key=lambda e: e.name):
                if not (entry.isdir() or entry.isfile()):
                    raise ValueError(entry.name)
                entry.mtime = 946684800
                entry.uid = entry.gid = 0
                entry.uname = entry.gname = ''
                entry.pax_headers = {}
                dest.addfile(entry, src.extractfile(entry) if entry.isfile() else None)
PY
python3 testing/sdk_release/audit.py "$out/files" "$work" > "$out/$version.sha256"
# Review the scoped transformation against candidate bytes in an isolated copy.
mkdir -p "$work/tooling" "$work/sdk/release"
cp tooling/{prepare-npm-sdk.sh,npm-sync.mjs} "$work/tooling/"
cp "$out/$version.sha256" "$work/sdk/release/"
(cd "$work" && bash tooling/prepare-npm-sdk.sh "$out/files" --review) |
  grep -E '^[0-9a-f]{64}  hexagon_ai-sdk-.*[.]tar$' > "$out/npm-$version.tar.sha256"
cat "$out"/*.sha256
