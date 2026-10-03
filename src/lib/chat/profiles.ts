/**
 * EataLyft Chat — Firebase UID ↔ Supabase profile bridge (server-only).
 *
 * Chat rows are keyed by profiles.id (UUID); callers authenticate with
 * Firebase. Every chat route resolves via this helper. Unlinked callers get
 * a 409 asking them to complete signup (profile row is created at signup).
 */
export async function profileIdFor(firebaseUid: string): Promise<string | null> {
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const sb = getAdminClient();
    if (!sb) return null;
    const { data } = await sb.from('profiles').select('id').eq('firebase_uid', firebaseUid).maybeSingle();
    return (data as { id?: string } | null)?.id ?? null;
  } catch {
    return null;
  }
}

export async function firebaseUidsFor(profileIds: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (profileIds.length === 0) return out;
  try {
    const { getAdminClient } = await import('@/lib/supabase/admin');
    const sb = getAdminClient();
    if (!sb) return out;
    const { data } = await sb.from('profiles').select('id,firebase_uid').in('id', profileIds);
    for (const r of ((data ?? []) as Array<{ id: string; firebase_uid: string | null }>)) {
      if (r.firebase_uid) out.set(r.id, r.firebase_uid);
    }
  } catch { /* best-effort */ }
  return out;
}
