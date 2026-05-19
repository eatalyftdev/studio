import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL      || '';
const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export async function createClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, supabaseAnon, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        } catch {
          // Called from a Server Component — middleware handles cookie refresh
        }
      },
    },
  });
}

export async function getServerUser() {
  try {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return null;
    return user;
  } catch {
    return null;
  }
}

export async function getServerProfile() {
  try {
    const user = await getServerUser();
    if (!user) return null;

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
