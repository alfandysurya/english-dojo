#!/bin/sh
# Starts an empty PostgreSQL in a temporary folder, runs test.sql in it, and removes it again. Needs PostgreSQL installed.
set -e
here=$(cd "$(dirname "$0")" && pwd)
bin=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1); PATH="${bin:+$bin:}$PATH"
dir=$(mktemp -d)
trap 'pg_ctl -D "$dir/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
initdb -D "$dir/db" -A trust -U postgres >/dev/null
pg_ctl -D "$dir/db" -o "-k $dir -c listen_addresses=''" -l "$dir/log" -w start >/dev/null
psql -h "$dir" -U postgres -f "$here/test.sql"
