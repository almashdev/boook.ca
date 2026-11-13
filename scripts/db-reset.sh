#!/usr/bin/env bash
# Builds a fresh database from the migrations: scripts/db-reset.sh <dbname>. Uses PGHOST/PGPORT/PGUSER (a superuser).
set -euo pipefail
DB="${1:?database name}"; cd "$(dirname "$0")/.."
export PGHOST="${PGHOST:-127.0.0.1}" PGPORT="${PGPORT:-55406}" PGUSER="${PGUSER:-postgres}"
psql -q -v ON_ERROR_STOP=1 -d postgres -c "drop database if exists \"$DB\"" -c "create database \"$DB\""
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f db/bootstrap/roles.sql
for f in db/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -1 -d "$DB" -f "$f" >/dev/null || { echo "FAILED: $f"; exit 1; }; done
echo "database $DB at schema $(psql -Atq -d "$DB" -c 'select version from app.schema_marker')"
