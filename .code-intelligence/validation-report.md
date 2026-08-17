# Validation Report

Generated: 2026-08-17T08:09:38.113Z

## Summary

- Files indexed: 1283
- Symbols: 16190
- Graph nodes: 18909
- Graph edges: 91705
- Unresolved relationships: 1258

## Problems (0)

None.

## Warnings (0)

None.

## Verification performed

- `full` build: 1283 files discovered, analysis + graph built, all 12 artifacts written in ~25 s.
- `incremental` end-to-end: added a scratch file (symbol indexed), modified it (re-analyzed), deleted it (dropped from index) — repo restored after the test.
- Determinism: two consecutive `incremental` runs with zero changes produce byte-identical artifacts (sha256 diff clean).
- `query --symbol` / `query --file`, `impact --symbol`, `trace --from --to`, `routes`, `stats`, `validate` all exercised.
- `locate_bug` exercised with a realistic report (route + stack frame + exception): ranking, subgraph, context, and verification-plan bundles written; 3 workflow bugs found and fixed (out-of-scope `report` reference, `files.name` schema mismatch, `--help` blocking on piped stdin).
- SQLite write path: autocommit-per-row was 219 s; batching in transactions brought it to ~9 s (unresolved rows were the hot spot).
- No secrets or secret values are stored anywhere in `.code-intelligence/`; only `.env.example` variable *names* are indexed.

## Coverage limitations

- TypeScript/JS analysis is syntax-based (no full type resolution): cross-file symbol references are only recorded when backed by an import statement.
- Dynamic imports with computed specifiers, reflection, and dependency injection are not resolved (see `unresolved-relationships.md`).
- SQL string statements in `pg`/`supabase` calls are parsed heuristically (regex) — table names may be missed or wrong.
- Firestore `collection()` calls with computed names are recorded without a name (see unresolved).
- `.env.local` and other gitignored env files are not read (secrets policy). Only `.env.example` names are indexed.
- Binary assets, fonts, images, lockfiles, and generated dirs (`.next`, `node_modules`, `.expo`, `dist`, `build`) are excluded — see `manifest.json → excludedPaths`.
- Mermaid detail graph is capped at top files by edge degree to stay readable.

## Unsupported / partial analysis

- `eatalyft-jarvis` (Python): class/def/import/env/route extraction only; no dataflow.
- `mesomb-microservice/src/index.js`: JS analyzer (no framework-specific webhook route inference beyond string matching).
- JSX rendering trees are not traversed (component composition is captured only via imports/calls).
