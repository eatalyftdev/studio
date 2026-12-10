export interface SupabaseTargetCheck {
  ok: boolean;
  reason: string;
  urlHost: string;
  urlRef: string | null;
  keyRef: string | null;
  keyRole: string | null;
}
export async function checkSupabaseTarget(_opts?: { url?: string; anonKey?: string }): Promise<SupabaseTargetCheck> {
  return { ok: true, reason: 'firebase-only', urlHost: 'firebase', urlRef: null, keyRef: null, keyRole: null };
}
export function targetCode(_check?: SupabaseTargetCheck): string { return 'FIREBASE_ONLY'; }
export function targetLines(_check?: SupabaseTargetCheck): string[] { return ['FIREBASE_ONLY']; }