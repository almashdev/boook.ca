#!/usr/bin/env bash
# The database suite: a fresh database from the migrations, the kit's test helpers, then every db/tests/*.sql.
set -euo pipefail
# psql's own error lines can carry table values (DETAIL, literal): the log shows them hidden (scripts/mask-sql-errors.sed).
psql() { command psql "$@" 2> >(sed -E -f "$(dirname "${BASH_SOURCE[0]}")/mask-sql-errors.sed" >&2); }
cd "$(dirname "$0")/.."
export PGTZ=America/Toronto  # as the app connects (src/lib/db/repo.ts)
export PGHOST="${PGHOST:-127.0.0.1}" PGPORT="${PGPORT:-55406}" PGUSER="${PGUSER:-postgres}"
DB="${TEST_DB:-boook_test}"
scripts/db-reset.sh "$DB" >/dev/null
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f node_modules/@almash/kit/src/sql/test-helpers.sql
psql -q -d "$DB" -c "grant usage on schema test to anon, authenticated, service_role; grant execute on all functions in schema test to anon, authenticated, service_role" 
NEWEST=$((10#$(ls db/migrations | tail -1 | cut -c1-4)))
for f in db/tests/*.sql; do psql -q -v ON_ERROR_STOP=1 -v newest="$NEWEST" -d "$DB" -f "$f" >/dev/null 2>"/tmp/boook-dbtest.err" || { echo "ERROR in $f"; cat /tmp/boook-dbtest.err | grep -v WARNING | head -20; exit 1; }; done
psql -Atq -d "$DB" -c "select 'FAIL  ' || suite || ': ' || name || coalesce('  (' || detail || ')', '') from test.results where not passed order by id"
N=$(psql -Atq -d "$DB" -c "select count(*) from test.results"); F=$(psql -Atq -d "$DB" -c "select count(*) from test.results where not passed")
echo "db tests: $N run, $F failed"; [ "$F" = "0" ]
bash scripts/test-upgrade.sh
