/**
 * EataLyft — Server-side Supabase client (SSR / Route Handlers / Server Actions).
 * Uses the anon key + reads cookies to forward the user session.
 * Import ONLY in server components, route handlers, and server actions.
 * Never import from 'use client' files.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL      || '';
const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

/**
 * Creates a Supabase client that forwards the incoming request cookies
 * so RLS policies see the authenticated user.
 */
export async function createServerClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();

  // Collect all sb-* auth token chunks from cookies
  const PROJECT_REF = supabaseUrl.match(/https:\/\/([^.]+)\./)?.[1] ?? '';
  const BASE_KEY    = `sb-${PROJECT_REF}-auth-token`;

  // Support both single-cookie and chunked cookie formats
  let rawToken = cookieStore.get(BASE_KEY)?.value ?? null;
  if (!rawToken) {
    const chunks: string[] = [];
    for (let i = 0; i < 10; i++) {
      const chunk = cookieStore.get(`${BASE_KEY}.${i}`)?.value;
      if (!chunk) break;
      chunks.push(chunk);
    }
    if (chunks.length) rawToken = chunks.join('');
  }

  const client = createClient(supabaseUrl, supabaseAnon, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: rawToken
        ? { Authorization: `Bearer ${JSON.parse(rawToken).access_token}` }
        : {},
    },
  });

  return client;
}

/**
 * Returns the currently authenticated user from the server-side session.
 * Returns null if no valid session exists.
 */
export async function getServerUser() {
  try {
    const client = await createServerClient();
    const { data: { user }, error } = await client.auth.getUser();
    if (error || !user) return null;
    return user;
  } catch {
    return null;
  }
}

/**
 * Returns the user's profile row (including role, status) from the profiles table.
 */
export async function getServerProfile() {
  try {
    const user = await getServerUser();
    if (!user) return null;

    // Use admin client to bypass RLS for server-side profile lookups
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const admin = getAdminClient();
    if (!admin) return null;

    const { data } = await admin
      .from('profiles')
      .select('id, email, role, status, must_change_password, display_name, photo_url')
      .eq('id', user.id)
      .single();

    return data ?? null;
  } catch {
    return null;
  }
}
