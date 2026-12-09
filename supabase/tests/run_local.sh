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

# Upgrade path: a database on the initial schema, with players rated by attributes,
# then the later migrations.
$P -d postgres -c 'drop database if exists pelada_upgrade' -c 'create database pelada_upgrade'
$P -d pelada_upgrade -f supabase/tests/local_stubs.sql 2>/dev/null
first=$(ls supabase/migrations/*.sql | head -1)
$P -d pelada_upgrade -f "$first"
$P -d pelada_upgrade -f supabase/tests/upgrade_star_rating.sql
for f in $(ls supabase/migrations/*.sql | tail -n +2); do
  $P -d pelada_upgrade -f "$f"
done
$P -d pelada_upgrade -v check=1 -f supabase/tests/upgrade_star_rating.sql
