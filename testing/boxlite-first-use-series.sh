#!/usr/bin/env bash
# Isolated public-release measurements. Only the model weights may be cached.
set -euo pipefail
umask 077
[[ ${GITHUB_ACTIONS:-} == true && -d ${RUNNER_TEMP:?} ]]
weights="$RUNNER_TEMP/first-use-model/qwen.gguf"
digest=3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597
if [[ ${1:-} == prepare ]]; then
  mkdir -p "$(dirname "$weights")"
  if [[ ! -f $weights ]]; then
    curl -fsSL --retry 3 --max-time 300 \
      'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/a06e946bb6b655725eafa393f4a9745d460374c9/Qwen3-4B-Instruct-2507-Q4_K_M.gguf' -o "$weights"
  fi
  echo "$digest  $weights" | sha256sum -c -
  exit
fi
echo "$digest  $weights" | sha256sum -c -
[[ $PUBLIC_INSTALLER_SHA256 =~ ^[a-f0-9]{64}$ && $PUBLIC_RELEASE_TAG =~ ^v[0-9][0-9A-Za-z.-]+$ ]]
work=$(mktemp -d "$RUNNER_TEMP/first-use.XXXXXXXX")
export HOME="$work/home"
mkdir -m 700 "$HOME"
export PATH=/usr/bin:/bin
unset HEXAGON_MODEL_KEY HEXAGON_MODEL_URL HEXAGON_DATA_DIR
fetch() {
  curl -fsSL --retry 3 --max-time 300 "$1" -o "$2"
  echo "$3  $2" | sha256sum -c -
}
fetch 'https://github.com/ggml-org/llama.cpp/releases/download/b13747/llama-b13747-bin-ubuntu-x64.tar.gz' \
  "$work/server.tar.gz" 7a46323aa9dd745e374e3f9a99ea2e0a078cd0e28101452f4d1077999b74faad
tar xzf "$work/server.tar.gz" -C "$work"
server=$(find "$work" -name llama-server -type f -print -quit)
test -x "$server"
model=Qwen3-4B-Instruct-2507
LD_LIBRARY_PATH="$(dirname "$server")" "$server" -m "$weights" -a "$model" \
  -t 4 -c 16384 --parallel 1 --host 127.0.0.1 --port 11434 --jinja --temp 0 --seed 42 \
  > "$work/server.log" 2>&1 &
pid=$!
launcher="$HOME/.local/bin/hexagon"
finish() {
  if [[ -x $launcher ]]; then "$launcher" stop >/dev/null 2>&1 || true; fi
  kill "$pid" 2>/dev/null || true
  wait "$pid" || true
}
trap finish EXIT
for _ in {1..90}; do
  kill -0 "$pid"
  if curl -fs http://127.0.0.1:11434/health >/dev/null; then break; fi
  sleep 1
done
curl -fsS http://127.0.0.1:11434/health >/dev/null
[[ ! -e "$HOME/.hexagon" && ! -e "$HOME/.boxlite" && ! -e "$HOME/.npm" ]]
echo "Runner $(uname -m), $(nproc) CPUs, $(awk '/MemTotal:/ {print $2}' /proc/meminfo) KiB RAM"
received() { awk 'NR > 2 && $1 != "lo:" {s+=$2} END {printf "%.0f",s}' /proc/net/dev; }
before=$(received)
start=$(python3 -c 'import time; print(time.monotonic())')
cd "$work"
curl --proto '=https' --proto-redir '=https' -fsSL --retry 3 \
  "https://github.com/NexusFox88/Hexagon/releases/download/$PUBLIC_RELEASE_TAG/install.sh" -o install.sh
echo "$PUBLIC_INSTALLER_SHA256  install.sh" | sha256sum -c -
bash install.sh
cd "$HOME"
"$launcher"
python3 -c 'import time,sys; print("Installed and running: %.2fs" % (time.monotonic()-float(sys.argv[1])))' "$start"
echo "Runner received $(( $(received) - before )) bytes during installation and launch"
data="$HOME/.hexagon/boxlite"
port=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["api"])' "$data/local-ports.json")
sample() {
  "$RUNNER_TEMP/browser/bin/python" "$GITHUB_WORKSPACE/testing/browser/boxlite-first-use.py" \
    --channel chrome --base "http://127.0.0.1:$port" --sample-only --run-local-model "$model" "$@"
  test -z "$(ls -A "$data/boxlite/boxes")"
}
sample --fresh-start "$start"
echo 'Cold review verified, VM inventory empty.'
if (( TRIAL <= 10 )); then
  sample
  echo 'Warm review verified, VM inventory empty.'
fi
