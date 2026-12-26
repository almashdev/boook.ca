#!/usr/bin/env bash
# The first minutes after a deploy: a database at 0139 with stays already in it (db/upgrade/before.sql) takes the later
# migrations, then db/upgrade/after.sql runs the ticks and looks at who would be written to, charged or given a To do.
set -euo pipefail
cd "$(dirname "$0")/.."
export PGTZ=America/Toronto  # as the app connects (src/lib/db/repo.ts)
export PGHOST="${PGHOST:-127.0.0.1}" PGPORT="${PGPORT:-55406}" PGUSER="${PGUSER:-postgres}" PGOPTIONS="-c client_min_messages=error"
DB="${TEST_DB:-boook_test}_upgrade"
trap 'psql -q -d postgres -c "drop database if exists \"$DB\""' EXIT
psql -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists \"$DB\"" -c "create database \"$DB\""
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f db/bootstrap/roles.sql
seeded=
for f in db/migrations/*.sql; do
  if [ -z "$seeded" ] && [ "$((10#$(basename "$f" | cut -c1-4)))" -gt 139 ]; then psql -q -v ON_ERROR_STOP=1 -1 -d "$DB" -f db/upgrade/before.sql >/dev/null; seeded=1; fi
  b="db/upgrade/before-$(basename "$f" | cut -c1-4).sql"  # rows of the day before one migration
  if [ -f "$b" ]; then psql -q -v ON_ERROR_STOP=1 -1 -d "$DB" -f "$b" >/dev/null; fi
  psql -q -v ON_ERROR_STOP=1 -1 -d "$DB" -f "$f" >/dev/null || { echo "FAILED on a database with rows: $f"; exit 1; }
done
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f node_modules/@almash/kit/src/sql/test-helpers.sql >/dev/null
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f db/upgrade/after.sql >/dev/null
psql -Atq -d "$DB" -c "select 'FAIL  ' || suite || ': ' || name || coalesce('  (' || detail || ')', '') from test.results where not passed order by id"
N=$(psql -Atq -d "$DB" -c "select count(*) from test.results"); F=$(psql -Atq -d "$DB" -c "select count(*) from test.results where not passed")
echo "upgrade tests: $N run, $F failed"; [ "$F" = "0" ]
