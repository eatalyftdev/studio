# MIGRATIONS-PROTOCOL.md

**Authoritative rules for every schema change in this repository.**

Every schema change (new table, column, index, function, trigger, RLS
policy, storage bucket) gets its OWN new, numbered migration file under
`supabase/migrations/`, named:

    <YYYYMMDD>_<short_description>.sql

**Never edit an already-applied migration.** Once a migration has been
replayed against any environment (staging or production), that file is
immutable history. The ONLY way to change the schema after that point is a
NEW migration file on top. Re-numbers/re-ordering of applied files is
forbidden (it rewrites history and can silently change what already ran).
If you find a bug in an applied migration, you add a NEW corrective
migration - you do NOT edit the applied file.

A reverse migration file turns the change OFF. Because applying in a
half-done state is the worst failure mode we know, the forward migration is
developed together with its reverse, and the pair is tested together.

## Mandatory contents of every migration file

Every migration file MUST be:

1. **Idempotent.** Running the file twice is a no-op the second time.
   - `CREATE TABLE ... IF NOT EXISTS`
   - `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`
   - `CREATE UNIQUE INDEX ... IF NOT EXISTS`
   - `CREATE OR REPLACE FUNCTION`
   - `DO $$ ... $$` guarded by `exists` checks before any schema change
   - `INSERT ... ON CONFLICT (...) DO NOTHING` / `DO UPDATE` (never a bare
     `INSERT` that could duplicate)
   - `CREATE POLICY IF NOT EXISTS` (Postgres 15+ supports IF NOT EXISTS on
     policies; use it), or a `DROP POLICY IF EXISTS` + `CREATE POLICY` pair
   - Triggers: `DROP TRIGGER IF EXISTS ... ON ...` then `CREATE TRIGGER`,
     or `CREATE TRIGGER` guarded by an exists-check DO-block.

2. **Wrapped in its own transaction.**
   - A file that MUST look idempotent to "if it fails, nothing happened":
     `begin; ... commit;` around the WHOLE file.
   - If a file mixes seed data and schema, keep a
     `exceptions` comment noting that the rollback is partial.

3. **A one-line comment block at the very top** stating:
   - which feature it belongs to, and
   - what it changes (tables/columns/functions/policies/buckets, one line).

   ```
   -- [FEATURE] <feature name>
   -- [CHANGES] <what this migration changes, comma-separated>
   ```

4. **A matching reverse**, `<same_name>_reverse.sql`, whenever the change is
   reversible. The reverse must:
   - reference the identical identifiers (exact names, exact case),
   - be wrapped in its own `begin; ... commit;`, and
   - be safe to run even if the forward ran long ago (use guard clauses).
   Only genuinely irreversible seed/data changes skip the reverse - and then
   that skip is EXPLICIT: a comment in the forward file stating why.

## Rule 2 - a correct migration is a pair with its reverse

A NORMAL migration is two files:

```
supabase/migrations/
  20260501_add_provider_columns.sql     <- forward
  20260501_add_provider_columns_reverse.sql  <- reverse
```

The forward is THE migration: idempotent, transaction-wrapped, RLS-complete,
seeded. The reverse is the tested undo path for exactly the same feature.
Every forward that is reversible has a matching reverse. This is how the
MIGRATION PLAN stays honest about "what would it take to go back".

One forward migration = one reverse migration. Every file pair shares the
same timestamp prefix. The reverse migrakes precedence far less.

## Rule 3 - RLS on every table

Every migration that creates or alters a table must include, in the SAME
file:

- `ALTER TABLE <t> ENABLE ROW LEVEL SECURITY;` for EVERY table it creates
  (Postgres defaults RLS ON; we explicitly re-assert it).
- At least one `CREATE POLICY` (or the explicit deny-by-default policy) so
  no table is left open.
- If a migration creates a table without RLS+LIPO policy, that is a BUG in
  the migration - it ISN'T accepted.

## Rule 4 - storage buckets & RLS

- Storage bucket creation: `insert into storage.buckets ... on conflict do
  nothing` (never plain insert).
- Bucket policy: an `insert into storage.policies ... on conflict do
  nothing` for public-read scenarios.

## Rule 5 - the reverse pairing file must be byte-safe

_See RULE-1 in BUILD-MASTER-SCHEMA protocol._ No migration may rename, drop,
or retype a column; that includes the reverse. A well-formed reverse only
runs `alter table drop column if exists`, which never destroys another
column, index, or comment from an unrelated migration.

## Exceptions (write them down, don't hide them)

- If a change is NOT reversible (e.g. a seed that must never be removed, or
  a column required by external clients), the forward file MUST say so in a
  comment and explain WHY the reverse is omitted.
- The list of historical seed/config migrations that are forward-only
  baseline (and therefore have NO reverse) lives in
  `SCHEMA-CONSOLIDATION-DIFF.md`. Any new forward-only migration adds itself
  to that list.
