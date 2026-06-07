---
name: Supabase client.ts compat pattern
description: Required exports and directives when replacing src/lib/supabase/client.ts in this project
---

## Rule
When replacing `src/lib/supabase/client.ts` always export BOTH `createClient` (function) AND `supabase` (singleton). 30+ files across the codebase do `import { supabase } from '@/lib/supabase/client'` and cannot all be updated individually.

**Critical: `createClient` must have an explicit non-null return type.**
`createClient(): SupabaseClient<Database>` with `return _client!`. Without this, TypeScript infers `SupabaseClient<Database> | null`, which flows into the proxy type (`ReturnType<typeof createClient>`), causing every `.from().select().single()` call to produce `data: never` — leading to `Property 'x' does not exist on type 'never'` build errors.

**Critical: `src/types/database.types.ts` must NOT use self-referential types.**
Never write `Insert: Omit<Database['public']['Tables']['profiles']['Row'], ...>` — this creates circular type resolution that makes TypeScript produce `never` for ALL query results across the entire codebase. Define flat, non-circular row interfaces first, then reference those interfaces in the `Database` shape:
```ts
interface ProfileRow { id: string; must_change_password: boolean; ... }
profiles: { Row: ProfileRow; Insert: Omit<ProfileRow, 'created_at'>; ... }
```

## Correct pattern
```ts
// Lazy singleton proxy — defers createBrowserClient() until first property access
export const supabase = new Proxy({} as ReturnType<typeof createClient>, {
  get(_target, prop, receiver) { return Reflect.get(createClient(), prop, receiver) },
  set(_target, prop, value)    { return Reflect.set(createClient(), prop, value) },
})
```

## Do NOT add 'use client' directive
The file must NOT have `'use client'` at the top. Files like `src/lib/api-client.ts`, `src/services/auth.service.ts`, and API routes (`route.ts`) import from this module server-side. Adding `'use client'` breaks those imports. `createBrowserClient` from `@supabase/ssr` is SSR-safe and doesn't need the directive.

**Why:** Build failed on Vercel with `Type error: Module has no exported member 'supabase'` across 30+ files because the new client.ts only exported `createClient`. The proxy pattern restores backward-compat without touching any consuming files.
