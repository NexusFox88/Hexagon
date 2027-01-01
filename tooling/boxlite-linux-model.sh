#!/usr/bin/env bash
# CI-only inference fixture. The model, inference server and temporary identity
# live on the same isolated runner. No cloud sandbox or account key is used.
set -euo pipefail
umask 077
: "${RUNNER_TEMP:?Requires an isolated Linux runner}"
test "${GITHUB_ACTIONS:-}" = true
work=$(mktemp -d "$RUNNER_TEMP/hexagon-local-model.XXXXXXXX")
launcher="${HEXAGON_RUNNER_LAUNCHER:-$RUNNER_TEMP/installed/hexagon}"
export HOME="$RUNNER_TEMP/empty"
export HEXAGON_DATA_DIR="$HOME/.hexagon/boxlite"
export HEXAGON_BOXLITE_HOST_CERT="$work/leaf.pem"
export HEXAGON_MODEL_URL=https://host.boxlite.internal:18931
export HEXAGON_MODEL_ID=Qwen3-4B-Instruct-2507
export HEXAGON_MODEL_KEY=$(openssl rand -hex 32)
echo "::add-mask::$HEXAGON_MODEL_KEY"
printf '%s\n' "$HEXAGON_MODEL_KEY" > "$work/access"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -keyout "$work/key.pem" \
  -out "$work/leaf.pem" -subj '/CN=host.boxlite.internal' \
  -addext 'subjectAltName=DNS:host.boxlite.internal' -addext 'basicConstraints=critical,CA:FALSE' 2>/dev/null
fetch() {
  curl -fsSL --retry 3 --connect-timeout 15 --max-time 300 "$1" -o "$2"
  echo "$3  $2" | sha256sum -c -
}
fetch 'https://github.com/ggml-org/llama.cpp/releases/download/b13747/llama-b13747-bin-ubuntu-x64.tar.gz' \
  "$work/server.tar.gz" 7a46323aa9dd745e374e3f9a99ea2e0a078cd0e28101452f4d1077999b74faad
tar xzf "$work/server.tar.gz" -C "$work"
server=$(find "$work" -name llama-server -type f -print -quit)
test -x "$server"
fetch 'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf' \
  "$work/model.gguf" 3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597
# The host resolves the name to loopback. The VM uses BoxLite's own DNS alias.
echo "127.0.0.1 host.boxlite.internal" | sudo tee -a /etc/hosts
LD_LIBRARY_PATH="$(dirname "$server")" "$server" -m "$work/model.gguf" -a "$HEXAGON_MODEL_ID" \
  -t 4 -c 16384 --parallel 1 --host 127.0.0.1 --port 18931 --jinja --temp 0 --seed 42 \
  --ssl-cert-file "$work/leaf.pem" --ssl-key-file "$work/key.pem" --api-key-file "$work/access" \
  > "$work/server.log" 2>&1 &
pid=$!
finish() {
  if (( $? != 0 )); then
    node --input-type=module <<'NODE' || true
import { Hexagon } from './sdk/typescript/dist/index.js';
import { readFile } from 'node:fs/promises';
const dataDirectory = process.env.HEXAGON_DATA_DIR;
try {
  const job = JSON.parse(await readFile(dataDirectory+'/first-task.json','utf8'));
  const api = await Hexagon.local({ dataDirectory });
  const {events} = await api.events(job.run);
  const run = await api.run(job.run);
  const output = run.output?.text || '';
  console.log('Diagnostic counts', { events:events.length, outputLength:output.length,
    literalToolMarkup:/<tool_call>/.test(output), mentionedFile:output.includes('hello.txt'),
    artifacts:(await api.artifacts(job.run)).artifacts.length });
} catch { console.log('No accessible first-task record.'); }
NODE
  fi
  "$launcher" stop > /dev/null 2>&1 || true
  kill "$pid" 2>/dev/null || true
  wait "$pid" || true
}
trap finish EXIT
for _ in {1..90}; do
  if ! kill -0 "$pid" 2>/dev/null; then
    grep -Ei 'unsupported|not found|unknown argument|error|failed' "$work/server.log" | head -6
    exit 1
  fi
  if curl --cacert "$work/leaf.pem" -fs "$HEXAGON_MODEL_URL/health" > /dev/null; then break; fi
  sleep 1
done
curl --cacert "$work/leaf.pem" -fsS "$HEXAGON_MODEL_URL/health"
# Print only the launcher's fixed stage records. Never echo model output or a journal.
start=$(cut -d" " -f1 /proc/uptime)
PATH=/usr/bin:/bin "$launcher" quickstart --sandbox boxlite --allow-guest-model-key \
  | grep -E '^\[[0-9.]+s\] |^First result:'
printf 'Hello from Hexagon\n' | cmp - "$HEXAGON_DATA_DIR/hello.txt"
awk -v start="$start" '{printf "Through first readback and cleanup: %.2fs (prepared model)\n", $1-start}' /proc/uptime
unset HEXAGON_MODEL_KEY
PATH=/usr/bin:/bin "$launcher" quickstart --resume > "$work/resumed.log"
printf 'Hello from Hexagon\n' | cmp - "$HEXAGON_DATA_DIR/hello.txt"
npm run verify:boxlite -- --allow-two-model-runs
test -z "$(ls -A "$HEXAGON_DATA_DIR/boxlite/boxes")"
echo 'Verified packaged Pi + local Qwen, two SDK Runs and empty VM inventory.'
# Exercise the default browser form in a new workspace. The CI-only HTTPS
# endpoint requires authentication. No discovery server is listening.
"$launcher" stop
export HEXAGON_MODEL_URL="$HEXAGON_MODEL_URL/v1"
export HOME="$work/customer"
mkdir -m 700 "$HOME"
export HEXAGON_DATA_DIR="$HOME/.hexagon/boxlite"
options=()
if [[ -n ${PUBLIC_INSTALLER_SHA256:-} ]]; then
  # Use a new home and the public download, with no saved connections or sibling archive.
  [[ $PUBLIC_INSTALLER_SHA256 =~ ^[a-f0-9]{64}$ && $PUBLIC_RELEASE_TAG =~ ^v[0-9][0-9A-Za-z.-]+$ ]]
  launcher="$HOME/.local/bin/hexagon"
  start=$(python3 -c 'import time;print(time.monotonic())')
  echo "Starting public installer with an empty home and a prepared model."
  curl --proto '=https' --proto-redir '=https' -fsSL --retry 3 \
    "https://github.com/NexusFox88/Hexagon/releases/download/$PUBLIC_RELEASE_TAG/install.sh" -o "$work/install.sh"
  echo "$PUBLIC_INSTALLER_SHA256  $work/install.sh" | sha256sum -c -
  PATH=/usr/bin:/bin bash "$work/install.sh"
  PATH=/usr/bin:/bin "$launcher"
  options+=(--fresh-start "$start")
else
  launcher="$HOME/.local/bin/hexagon"
  PATH=/usr/bin:/bin bash "$GITHUB_WORKSPACE/.local/releases/install.sh"
  PATH=/usr/bin:/bin "$launcher" start
fi
port=$(node -p "require(process.env.HEXAGON_DATA_DIR+'/local-ports.json').api")
HEXAGON_MODEL_KEY="$(<"$work/access")" "$RUNNER_TEMP/browser/bin/python" testing/browser/boxlite-first-use.py \
  --channel chrome --base "http://127.0.0.1:$port" --run-https-model \
  --drop-ack --evidence "$work/review" "${options[@]}"
test -s "$work/review/review.md"
test -z "$(ls -A "$HEXAGON_DATA_DIR/boxlite/boxes")"
echo 'Verified browser review, retained report and empty VM inventory.'
if [[ -n ${PUBLIC_INSTALLER_SHA256:-} && -n ${PUBLIC_ARCHIVE_SHA256:-} ]]; then
  "$launcher" stop
  # Exercise the managed lifecycle with two actual releases. Only use the old
  # binary in a disposable home, never against the review database.
  (
    export HOME="$work/lifecycle"
    mkdir -m 700 "$HOME"
    export HEXAGON_DATA_DIR="$HOME/.hexagon/boxlite"
    cmd="$HOME/.local/bin/hexagon"
    versions="$HOME/.local/share/hexagon-boxlite/versions"
    file=hexagon-boxlite-linux-x64.tar.gz
    # Keep the upgrade fixture pinned even as new product tags are cut.
    if [[ "$PUBLIC_RELEASE_TAG" == v0.1.2 ]]; then
      baseline=v0.1.1
      previous=de7f98216917028593960b8a0c84810876e108ccead5897d9da51b58f9ada0b2
    else
      baseline=v0.1.2
      previous=f3ca39f806baf1f1342ea8bf7b3137cfe95639b1ef346d2c16ea4a053f3724f1
    fi
    current=${PUBLIC_ARCHIVE_SHA256:?}
    [[ $current =~ ^[a-f0-9]{64}$ ]]
    fetch "https://github.com/NexusFox88/Hexagon/releases/download/$baseline/$file" "$work/previous.tar.gz" "$previous"
    bash "$work/install.sh" "$work/previous.tar.gz" "$previous"
    "$cmd" upgrade "$GITHUB_WORKSPACE/.local/releases/$file" "$current"
    [[ $(<"$versions") == "$current $previous" ]]
    "$cmd" rollback
    [[ $(<"$versions") == "$previous $current" ]]
    "$cmd" rollback
    [[ $(<"$versions") == "$current $previous" ]]
    "$cmd" start
    if "$cmd" rollback; then exit 1; fi
    [[ $(<"$versions") == "$current $previous" ]]
    "$cmd" stop
    echo retained > "$HEXAGON_DATA_DIR/workspace-check"
    "$cmd" uninstall
    [[ ! -e $cmd && ! -e $versions && $(<"$HEXAGON_DATA_DIR/workspace-check") == retained ]]
    echo 'Verified public upgrade, rollback, active service protection and retained workspace.'
  )
fi
