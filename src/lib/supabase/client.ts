/**
 * Supabase browser client — stub (package not installed).
 * All methods return empty data so the app degrades gracefully.
 * Use Firebase / Firestore for data access.
 */

export const isSupabaseConfigured = false;

function noopQuery(): any {
  const q: any = {
    select:      () => q,
    insert:      () => q,
    update:      () => q,
    upsert:      () => q,
    delete:      () => q,
    eq:          () => q,
    neq:         () => q,
    in:          () => q,
    not:         () => q,
    is:          () => q,
    contains:    () => q,
    order:       () => q,
    limit:       () => q,
    range:       () => q,
    single:      () => Promise.resolve({ data: null, error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then:        (resolve: (v: any) => any) =>
                   Promise.resolve({ data: null, error: null }).then(resolve),
  };
  return q;
}

function makeNoopClient(): any {
  return {
    from: () => noopQuery(),
    channel: (_name: string) => ({
      on: () => ({ subscribe: () => ({}) }),
      subscribe: () => ({}),
    }),
    removeChannel: () => Promise.resolve(),
    rpc: () => Promise.resolve({ data: null, error: null }),
    storage: {
      from: () => ({
        upload:       () => Promise.resolve({ data: null, error: null }),
        getPublicUrl: () => ({ data: { publicUrl: '' } }),
      }),
    },
    auth: {
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      getUser:    () => Promise.resolve({ data: { user: null },    error: null }),
      signOut:    () => Promise.resolve({ error: null }),
    },
  };
}

export function createClient(): any {
  return makeNoopClient();
}

export const supabase: any = new Proxy({} as any, {
  get(_target, prop, receiver) {
    return Reflect.get(makeNoopClient(), prop, receiver);
  },
  set() { return true; },
});
