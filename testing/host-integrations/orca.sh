#!/usr/bin/env bash
# Exercise the published headless runtime using a private profile and a disposable repository.
set -euo pipefail
checkout=$PWD
root=$(mktemp -d)
export HOME="$root/home" ORCA_USER_DATA_PATH="$root/data"
mkdir -p "$HOME" "$root/app" "$root/project"
cd "$root"
curl --fail --retry 3 -sSL -o server.tgz https://github.com/stablyai/orca/releases/download/v1.4.328/orca-server-linux-x64.tar.gz
echo '44e69c82941aac93f6ccbf0424425af09b1ed18eddeb22a29a41be8edfbd159a  server.tgz' | sha256sum -c -
tar xzf server.tgz -C app --strip-components=1
bin="$root/app/bin/orca-ide"
"$bin" --version
git -C project init -q -b main
git -C project -c user.name=Fixture -c user.email=fixture@example.invalid commit -qm initial --allow-empty
function start_runtime {
  "$bin" serve --bind 127.0.0.1 --no-pairing --port 17681 >runtime.log 2>&1 &
  server=$!
  for i in {1..40}; do
    if "$bin" terminal list --json >current.json 2>cli.log; then return; fi
    sleep 1
  done
  grep -Ei 'error|failed|unavailable' runtime.log cli.log | head -c 900
  return 1
}
function stop_runtime {
  kill -TERM "$server" 2>/dev/null || true
  wait "$server" || true
}
trap 'if [[ -n "${server:-}" ]]; then stop_runtime; fi' EXIT
start_runtime
"$bin" repo add --path "$root/project" --kind git --json >project.json
"$bin" worktree list --json >worktrees.json
for n in 1 2; do
  "$bin" terminal create --worktree "path:$root/project" --title repair --command "echo worker-$n >> '$root/tasks'; sleep 120" --json >"seat$n.json"
done
sleep 3
"$bin" terminal list --json >before.json
test "$(sort -u tasks | wc -l)" -eq 2
stop_runtime
server=''
start_runtime
"$bin" terminal list --json >after.json
sleep 2
test "$(wc -l < tasks)" -eq 2
cd "$checkout"
node_modules/.bin/tsx testing/host-integrations/orca.mts "$root/before.json" "$root/after.json"
