/**
 * Supabase server client — DATA ONLY.
 * Auth is handled by Firebase. Never call supabase.auth.* from here.
 */
import { createClient as _createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database.types'

type SupabaseClient = ReturnType<typeof _createClient<Database>>
let _serviceClient: SupabaseClient | null = null

/** Server-side client using the service-role key — bypasses RLS. */
export function createServerSupabaseClient() {
  if (_serviceClient) return _serviceClient
  _serviceClient = _createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken:   false,
        persistSession:     false,
        detectSessionInUrl: false,
      },
    }
  )
  return _serviceClient
}

/** Backward-compatible alias — keeps `import { createClient }` calls working. */
export { createServerSupabaseClient as createClient }
