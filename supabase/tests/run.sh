#!/bin/sh
# Runs the migrations and the checks on a throwaway database. Needs a local Postgres 15+ (PGHOST, PGUSER).
set -e
cd "$(dirname "$0")/.."
DB=jirani_test_$$
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -qX -v ON_ERROR_STOP=1 -d "$DB" -f tests/stub.sql
for f in migrations/*.sql; do psql -qX -v ON_ERROR_STOP=1 -d "$DB" -f "$f"; done
psql -qXAt -d "$DB" -f tests/real_shops.sql 2>&1 | grep -v '^$' | sed 's/^.*NOTICE:  //'
