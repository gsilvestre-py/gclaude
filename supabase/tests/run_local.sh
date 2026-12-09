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
$P -d pelada_test -f supabase/tests/links_test.sql

# Upgrade paths: a database on the initial schema, with players rated by attributes,
# then the later migrations. "whole" runs all of them; "half" skips the whole-star
# script, as when someone runs only the half-star one. The last migration runs twice
# to check it can be run again.
upgrade() {
  local mode=$1
  $P -d postgres -c 'drop database if exists pelada_upgrade' -c 'create database pelada_upgrade'
  $P -d pelada_upgrade -f supabase/tests/local_stubs.sql 2>/dev/null
  $P -d pelada_upgrade -f "$(ls supabase/migrations/*.sql | head -1)"
  $P -d pelada_upgrade -f supabase/tests/upgrade_star_rating.sql
  for f in $(ls supabase/migrations/*.sql | tail -n +2); do
    if [ "$mode" = half ] && [[ "$f" == *_star_rating.sql ]]; then continue; fi
    $P -d pelada_upgrade -f "$f"
  done
  $P -d pelada_upgrade -f "$(ls supabase/migrations/*.sql | tail -1)"
  $P -d pelada_upgrade -v check="$mode" -f supabase/tests/upgrade_star_rating.sql
}
upgrade whole
upgrade half
