#!/usr/bin/env bash
#
# Clean-database migration test (ITEM 0.2).
#
# Boots a throwaway Postgres, bootstraps the Supabase-managed bits the bus
# migrations reference (anon/authenticated/service_role roles, auth.uid(),
# storage.buckets/objects), then applies the bus migrations in order with
# ON_ERROR_STOP=1 so any ordering defect (e.g. the historical COMMIT-before-DDL
# in 20261002) aborts the run. Exits non-zero on the first failure.
#
# Requires: docker (with a running daemon). Run from the repo root:
#   bash supabase/checks/clean_db_test.sh
#
set -euo pipefail

PG_IMAGE="${PG_IMAGE:-postgres:16}"
NAME="eatalyft-clean-db-test"
PORT="${PORT:-55432}"

MIGRATIONS=(
  supabase/migrations/20261002_bus_agency_schema.sql
  supabase/migrations/20261005_bus_operations.sql
  supabase/migrations/20261011_bus_manifests.sql
  supabase/migrations/20261018_agency_logos.sql
)

cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --name "$NAME" \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=postgres \
  -p "${PORT}:5432" "$PG_IMAGE" >/dev/null

echo "waiting for postgres…"
for _ in $(seq 1 60); do
  if docker exec "$NAME" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done

echo "== bootstrapping Supabase-like primitives"
docker exec -i "$NAME" psql -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
create extension if not exists pgcrypto;
create schema if not exists auth;
create schema if not exists storage;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;

create or replace function auth.uid() returns uuid
  language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;

create table if not exists storage.buckets (
  id text primary key,
  name text,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid
);
SQL

for f in "${MIGRATIONS[@]}"; do
  if [[ ! -f "$f" ]]; then
    echo "MISSING migration: $f" >&2
    exit 1
  fi
  echo "== applying $f"
  docker exec -i "$NAME" psql -v ON_ERROR_STOP=1 -U postgres -d postgres < "$f"
done

# ITEM 5: the RLS actor-matrix suite runs on the freshly migrated database
# (anon / customer / sub-agent A / manager A / manager B / admin). Any RAISE
# EXCEPTION inside the suite aborts psql (ON_ERROR_STOP) and fails the job.
if [[ "${RUN_RLS:-0}" == "1" ]]; then
  echo "== running RLS suite (supabase/tests/bus_manifests_rls.sql)"
  docker exec -i "$NAME" psql -v ON_ERROR_STOP=1 -U postgres -d postgres \
    < supabase/tests/bus_manifests_rls.sql
fi

echo "PASS: bus migrations applied in order on a clean database"
