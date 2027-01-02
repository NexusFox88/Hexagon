#!/usr/bin/env bash
# Exercise registry clients against an isolated PostgreSQL cluster, without publish access.
set -euo pipefail
case "${1:-}" in
  github|npm|pypi|registries) ;;
  candidate|scoped) set -- "$1" --archives "${2:?Provide the SDK archive directory}" ;;
  *) echo 'Expected github, npm, pypi, registries, candidate or scoped' >&2; exit 2 ;;
esac
export HEXAGON_TELEMETRY=0
if ! command -v initdb > /dev/null; then
  pg_bin=$(pg_config --bindir)
  export PATH="$pg_bin:$PATH"
fi
command -v initdb pg_ctl
mkdir -p .local
stage=$(mktemp -d .local/sdk-consumer.XXXXXXXX)
trap 'rm -rf "$stage"' EXIT
npm run build:local -- "$stage/server"
python3 testing/sdk_release/consumer.py "$@" --bundle "$stage/server"
