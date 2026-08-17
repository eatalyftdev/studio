# Verification Plan

Checks to run before claiming the bug is fixed. Nothing is 'fixed' until these pass.

## Tests

- No test files in the index cover the suspected files — consider writing one (see `covers` edges).

## Static checks
- [ ] `npm run typecheck` (tsc --noEmit)
- [ ] `npm run lint` (next lint)

## Runtime verification
- Reproduce the original symptom (endpoint call, job run, socket event, login flow).
- Watch server logs (`src/lib/server-logger.ts` / `error-logger.ts` emit points).
- Confirm the fix does not regress adjacent flows listed in `relevant-subgraph.json`.
