#!/usr/bin/env bash
# Runs the migrations and the scenario test on a local PostgreSQL.
# Usage: PGHOST=/path/to/socket PGPORT=54329 supabase/tests/run_local.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
P="psql -U ${PGUSER:-postgres} -v ON_ERROR_STOP=1 -q"
$P -d postgres -c 'drop database if exists pelada_test' -c 'create database pelada_test'
$P -d pelada_test -f supabase/tests/local_stubs.sql 2>/dev/null
for f in supabase/migrations/*.sql; do
  $P -d pelada_test -f "$f"
done
$P -d pelada_test -f supabase/tests/scenario_test.sql
