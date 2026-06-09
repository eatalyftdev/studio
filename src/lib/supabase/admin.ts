/**
 * Supabase admin client — stub (package not installed).
 * getAdminClient() always returns null.
 * Use getAdminFirestore() from @/lib/firebase-admin for server-side data access.
 */

export function getAdminClient(): null {
  return null;
}

function noopAdmin(): any {
  const q: any = {
    select:      () => q,
    insert:      () => Promise.resolve({ data: null, error: null }),
    update:      () => Promise.resolve({ error: null }),
    upsert:      () => Promise.resolve({ error: null }),
    delete:      () => Promise.resolve({ error: null }),
    eq:          () => q,
    neq:         () => q,
    single:      () => Promise.resolve({ data: null, error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
  };
  return {
    from: () => q,
    auth: {
      admin: {
        createUser:   () => Promise.resolve({ data: { user: null }, error: null }),
        deleteUser:   () => Promise.resolve({ error: null }),
        generateLink: () => Promise.resolve({ data: null }),
      },
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
    },
  };
}

export const supabaseAdmin: any = new Proxy({} as any, {
  get(_target, prop, receiver) {
    return Reflect.get(noopAdmin(), prop, receiver);
  },
});

export const isSupabaseAdminConfigured = false;
