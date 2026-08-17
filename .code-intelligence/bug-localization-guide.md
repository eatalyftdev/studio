# Bug Localization Guide

How to use the code intelligence index to investigate a bug quickly.

## Quick recipe

1. **Start from evidence**: a stack trace line, an error string, an endpoint, a failing test, or a symbol name.
2. **Query the index**:
   ```bash
   node .code-intelligence/scripts/index_codebase.mjs query --symbol rideApi.request
   node .code-intelligence/scripts/index_codebase.mjs query --file src/app/api/rides/request/route.ts
   node .code-intelligence/scripts/index_codebase.mjs impact --symbol createRideRequest
   node .code-intelligence/scripts/index_codebase.mjs trace --from file:src/app/api/rides/request/route.ts --to collection:firestore:rides
   ```
3. **Rank by evidence**: exact file/route matches first, then symbol matches, then string matches.
4. **Generate an investigation bundle** (recommended):
   ```bash
   node .code-intelligence/scripts/locate_bug.mjs --report "<paste stack trace / error / symptom>"
   # or pipe stdin:  cat trace.txt | node .code-intelligence/scripts/locate_bug.mjs
   # or read a file:  node .code-intelligence/scripts/locate_bug.mjs --report-file trace.txt
   ```
   Output lands in `.code-intelligence/bug-investigation/`.
5. **Verify before claiming a fix**: run `npm run typecheck`, `npm run lint`, and the relevant tests; inspect the failing request against runtime logs.

## Mapping symptoms → index artifacts

| Symptom | Query this |
|---|---|
| Stack trace file:line | `query --file <path>` then `impact --symbol <fn>` |
| HTTP 4xx/5xx on an endpoint | `query --file src/app/api/<path>/route.ts`; check route handler + middleware gates |
| UI screen broken | `query --file <page.tsx>`; find its API calls (`routeRefs`/`httpCalls`) |
| Firestore write failing | `collection:<backend>:<name>` node; rules in `firestore.rules`; `data-access` edges |
| Job not running | `queue:<name>` / `queuejob:<job>` nodes; `src/lib/redis/queues.ts` |
| Realtime event missing | `wsevent:<dir>:<name>` nodes; `server/websocket.ts` |
| Auth issue | `src/lib/session-jwt.ts`, `src/app/api/auth/session/route.ts`, `src/middleware.ts` |
| Env var missing | `env:<NAME>` nodes; `configs` table; `.env.example` |

## Confidence model

- `confirmed` — read directly from syntax (imports, declarations, calls in-file, route handlers).
- `inferred` — string-literal route refs, SQL string table names, dynamic imports, cross-file member calls.
- `unresolved` — listed in `unresolved-relationships.md` and the SQLite `unresolved` table; requires runtime verification.

## SQLite queries

```sql
-- all edges touching a file
SELECT * FROM edges WHERE source LIKE 'file:src/lib/payment.ts%' OR target LIKE 'file:src/lib/payment.ts%';
-- callers of a symbol
SELECT * FROM edges WHERE type='calls' AND target='sym:src/lib/payment.ts:function:initiatePayment:';
-- tests covering a file
SELECT source FROM edges WHERE type='covers' AND target='file:src/lib/payment.ts';
-- routes defined by a file
SELECT * FROM routes WHERE file_id='file:src/app/api/payments/initiate/route.ts';
```
