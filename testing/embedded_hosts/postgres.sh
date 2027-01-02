#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
unset PGSERVICE PGHOSTADDR PGOPTIONS PGPORT
export PGHOST=$(mktemp -d /tmp/hx-pg.XXXXXXXX) PGUSER=postgres PGDATABASE=postgres
trap 'pg_ctl -D "$PGHOST/db" -m fast -w stop >/dev/null && rm -rf "$PGHOST"' EXIT
initdb -D "$PGHOST/db" -U postgres -A trust --no-locale -E UTF8 >/dev/null
pg_ctl -D "$PGHOST/db" -o "-c listen_addresses='' -k $PGHOST" -l "$PGHOST/db.log" -w start >/dev/null
python postgres.py
node postgres.mjs
