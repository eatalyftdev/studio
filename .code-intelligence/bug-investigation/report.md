# Bug Investigation Report

Generated: 2026-08-17T08:18:31.223Z

## Input
```
<bug report / stack trace>
```

## Suspected root-cause area

No strong matches in the index. The bug may be in an external service, a generated artifact, or beyond the indexed paths.

## Reasoning (evidence, not guesses)

- Exact file/route matches carry the most weight; symbol/string matches carry less; graph proximity least.
- **Known (confirmed by syntax):** declarations, imports, in-file calls, route handlers, collection access.
- **Inferred:** string-literal route references, SQL-in-string tables, cross-file member calls, dynamic imports.
- **Requires direct inspection:** the actual runtime values, Firestore document shapes, and external API behavior.

## Next steps

1. Open the top-ranked files in `context.md` / `relevant-files.txt`.
2. Trace callers with: `node .code-intelligence/scripts/index_codebase.mjs impact --symbol <name>`
3. Trace flows with: `node .code-intelligence/scripts/index_codebase.mjs trace --from <node> --to <node>`
4. Run `verification-plan.md` before concluding anything is fixed.
