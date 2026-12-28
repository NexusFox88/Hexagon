#!/bin/bash
# Deterministic manager tests. No real dependencies or machine workspace.
set -euo pipefail
export COPYFILE_DISABLE=1
script="$PWD/tooling/install-boxlite.sh"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export HOME="$work/home with spaces"
unset HEXAGON_DATA_DIR
mkdir -p "$HOME/.hexagon/boxlite" "$work/bundle" "$HOME/.local/bin"
echo keep > "$HOME/.hexagon/boxlite/retained"
cmd="$HOME/.local/bin/hexagon"
bundle() {
  cat > "$work/bundle/hexagon" <<'STUB'
#!/bin/bash
set -eu
cd "$(dirname "$0")"
case "$1" in
 doctor) [[ $(cat version) != broken ]];;
 status) if [[ -f "$HOME/running" ]]; then echo running; else echo 'Local service is stopped.'; fi;;
 version) cat version;;
esac
STUB
  chmod 700 "$work/bundle/hexagon"
  echo "$1" > "$work/bundle/version"
  tar -czf "$work/$1.tar.gz" -C "$work/bundle" .
}
digest() { sha256sum < "$work/$1.tar.gz" | awk '{print $1}'; }
reject() { if "$@" >/dev/null 2>&1; then echo 'Unexpected success' >&2; exit 1; fi; }
bundle first; bundle second; bundle broken
touch "$cmd"
reject bash "$script" "$work/first.tar.gz" "$(digest first)"
test ! -s "$cmd"
rm "$cmd"
reject bash "$script" "$work/first.tar.gz" "$(digest second)"
test ! -e "$cmd"
cp "$work/first.tar.gz" "$work/hexagon-boxlite-linux-x64.tar.gz"
sed "s/^pinned_digest=''/pinned_digest='$(digest first)'/" "$script" > "$work/install.sh"
bash "$work/install.sh"
test "$("$cmd" version)" = first
reject "$cmd" rollback
reject "$cmd" upgrade "$work/broken.tar.gz" "$(digest broken)"
test "$("$cmd" version)" = first
touch "$HOME/running"
reject "$cmd" upgrade "$work/second.tar.gz" "$(digest second)"
reject "$cmd" uninstall
rm "$HOME/running"
"$cmd" upgrade "$work/second.tar.gz" "$(digest second)"
test "$("$cmd" version)" = second
"$cmd" rollback
test "$("$cmd" version)" = first
ln -s "$HOME/.hexagon" "$HOME/.local/share/hexagon-boxlite/$(digest broken)"
reject "$cmd" upgrade "$work/broken.tar.gz" "$(digest broken)"
"$cmd" uninstall
test ! -e "$cmd"
test "$(cat "$HOME/.hexagon/boxlite/retained")" = keep
echo 'Installer lifecycle passed with fixture archives.'

# Simulate a lost connection against a release-pinned installer. The second
# call only supplies the suffix and fails if the first download was discarded.
mkdir "$work/bin" "$work/remote"
cat > "$work/bin/curl" <<'CURL'
#!/bin/bash
set -eu
[[ "$*" == *"--continue-at -"* ]]
while [[ $1 != --output ]]; do shift; done
dest=$2
if [[ ! -s $dest ]]; then head -c 20 "$TEST_SOURCE" > "$dest";exit 18;fi
[[ $(wc -c < "$dest") -eq 20 ]]
tail -c +21 "$TEST_SOURCE" >> "$dest"
CURL
chmod 700 "$work/bin/curl"
export TEST_SOURCE="$work/first.tar.gz"
export PATH="$work/bin:$PATH"
sed "s/^pinned_tag=''/pinned_tag='v1.0.0'/" "$work/install.sh" > "$work/remote/install.sh"
reject bash "$work/remote/install.sh"
test ! -e "$cmd"
bash "$work/remote/install.sh"
test "$("$cmd" version)" = first
"$cmd" uninstall
echo 'Interrupted download recovery passed.'
