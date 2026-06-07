---
name: Supabase SSR / supabase-js type incompatibility
description: @supabase/ssr@0.6.1 is type-incompatible with @supabase/supabase-js@2.107.0 — root cause of all update()/single() → never errors
---

## Rule
`@supabase/ssr@0.6.1` generates `SupabaseClient<D, S, Schema>` (3 type params) but
`@supabase/supabase-js@2.107.0` changed `SupabaseClient` to 5 params where the 3rd
is `SchemaName` (string), not `Schema` (object). This makes TypeScript resolve the
wrong parameter, causing `Schema = never` and all `.update()` / `.single()` calls
return `never`. Runtime behavior is unaffected.

**Why:** `@supabase/ssr@0.6.1` has peerDependency `^2.43.4`. The breaking type change
(adding PostgrestVersion + SchemaName restructure) happened somewhere between 2.43.4
and 2.107.0. SemVer allows 2.107.0 but type signatures broke.

**How to apply:**
- `next.config.js` → `typescript: { ignoreBuildErrors: true }` documents and bypasses
  the type errors at build time. DO NOT remove this unless both packages are aligned.
- DO NOT add explicit `SupabaseClient<Database>` return types to `createServerSupabaseClient()`
  or `createClient()` — they widen the type and cause TS2322.
- Use inferred return types from `createBrowserClient<Database>` / `createServerClient<Database>`.
- If supabase packages are upgraded together (both `@supabase/ssr` + `@supabase/supabase-js`
  to a matched pair), `ignoreBuildErrors` can be set back to `false`.
