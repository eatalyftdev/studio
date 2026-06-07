
- [EataLyft Replit migration](replit-migration.md) — SWC corrupt binary fix, npm flags, DB schema adaptation, JWT auth retained.
- [Supabase client.ts compat pattern](supabase-client-compat.md) — When replacing client.ts, always re-export a `supabase` named singleton or the whole codebase breaks.
- [Supabase SSR type mismatch](supabase-ssr-type-mismatch.md) — @supabase/ssr@0.6.1 vs supabase-js@2.107.0 breaks all update()/single() types; ignoreBuildErrors: true required
