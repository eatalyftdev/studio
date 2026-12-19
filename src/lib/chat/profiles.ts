/**
 * EataLyft Chat — Firebase UID ↔ Supabase profile bridge (server-only).
 *
 * Supabase has been removed. Both helpers now degrade gracefully:
 * profileIdFor returns null, firebaseUidsFor returns an empty map.
 * Callers should handle null/empty (chat keys fall back to Firebase UID).
 */
export async function profileIdFor(firebaseUid: string): Promise<string | null> {
  return null;
}

export async function firebaseUidsFor(profileIds: string[]): Promise<Map<string, string>> {
  return new Map<string, string>();
}
