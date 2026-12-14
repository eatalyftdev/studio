function makeQueryBuilder(): any {
  const result = Promise.resolve({ data: [], error: null, count: 0 });
  const builder: any = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === 'then') return result.then.bind(result);
        if (prop === 'catch') return result.catch.bind(result);
        if (prop === 'finally') return result.finally.bind(result);
        if (prop === 'single' || prop === 'maybeSingle') {
          return () => Promise.resolve({ data: null, error: null });
        }
        return () => builder;
      },
    },
  );
  return builder;
}

export function makeNoopSupabaseClient(): any {
  return {
    from: () => makeQueryBuilder(),
    rpc: () => Promise.resolve({ data: null, error: null }),
    channel: () => ({
      on: function () { return this; },
      subscribe: function () { return this; },
      send: () => Promise.resolve('ok'),
      unsubscribe: () => Promise.resolve('ok'),
    }),
    removeChannel: () => Promise.resolve('ok'),
    auth: {
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      signOut: () => Promise.resolve({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      admin: {
        createUser: () => Promise.resolve({ data: { user: null }, error: null }),
        deleteUser: () => Promise.resolve({ data: null, error: null }),
        listUsers: () => Promise.resolve({ data: { users: [] }, error: null }),
      },
    },
    storage: {
      from: () => ({
        upload: () => Promise.resolve({ data: null, error: null }),
        remove: () => Promise.resolve({ data: null, error: null }),
        list: () => Promise.resolve({ data: [], error: null }),
        getPublicUrl: (path: string) => ({ data: { publicUrl: path } }),
        createSignedUrl: (path: string) => Promise.resolve({ data: { signedUrl: path }, error: null }),
        createSignedUploadUrl: (path: string) => Promise.resolve({ data: { signedUrl: path, path, token: '' }, error: null }),
      }),
    },
  };
}
export type SupabaseClient = any;
const _noop = makeNoopSupabaseClient();
export function getSupabaseAdmin() { return _noop; }
export function createServerSupabaseClient() { return _noop; }
export function getDbPool() { return { query: async <T = any>(_sql: string, _values?: any[]): Promise<{ rows: T[] }> => ({ rows: [] }), end: async () => {}, connect: async () => ({ query: async () => ({ rows: [] }), release: () => {} }) } as any; }
export const isSupabaseDbConfigured = false;
export async function query<T = any>(_sql: string, _values?: any[]): Promise<T[]> { return []; }
