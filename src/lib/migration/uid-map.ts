/**
 * Canonical Firebase UID → Supabase `auth.users.id` UUID map after migration.
 */
export class UidMap {
  private readonly firebaseToSupabase = new Map<string, string>();

  set(firebaseUid: string, supabaseUid: string) {
    this.firebaseToSupabase.set(firebaseUid, supabaseUid);
  }

  get(firebaseUid: string): string | undefined {
    return this.firebaseToSupabase.get(firebaseUid);
  }

  get size() {
    return this.firebaseToSupabase.size;
  }

  /** Replace any string leaf that matches a Firebase UID with the mapped Supabase UUID. */
  remapObject<T>(root: T): T {
    return this.deepRemap(root) as T;
  }

  private deepRemap(v: unknown): unknown {
    if (v === null || v === undefined) return v;
    if (typeof v === 'string') return this.firebaseToSupabase.get(v) ?? v;
    if (typeof v === 'number' || typeof v === 'boolean') return v;
    if (Array.isArray(v)) return v.map((x) => this.deepRemap(x));
    if (typeof v === 'object') {
      const obj = v as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(obj)) out[k] = this.deepRemap(val);
      return out;
    }
    return v;
  }

  snapshot(): Record<string, string> {
    return Object.fromEntries(this.firebaseToSupabase.entries());
  }
}
