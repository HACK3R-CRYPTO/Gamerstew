#!/usr/bin/env bash
# Disposable local PostgreSQL only. No production credentials or network.
set -euo pipefail
cd "$(dirname "$0")"/../..
dir=$(mktemp -d /tmp/arena-kickoff.XXXXXX)
initdb -D "$dir/db" -A trust >/dev/null
pg_ctl -D "$dir/db" -o "-k $dir -c listen_addresses=''" -l "$dir/log" start
trap 'pg_ctl -D "$dir/db" stop >/dev/null; python3 -c "import sys, shutil; shutil.rmtree(sys.argv[1])" "$dir"' EXIT
psql -X -h "$dir" -d postgres -v ON_ERROR_STOP=1 -f scripts/kickoff/check.sql
