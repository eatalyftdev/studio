import { getAdminFirestore } from '@/lib/firebase-admin';

// ── Constants ──

export const ADMIN_AUDIT_LOG_COLLECTION = 'admin_audit_logs';

// ── Types ──

export interface AdminAuditEntry {
  actorUid: string;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}

// ── Helpers ──

/**
 * Immutably records an admin/operator action in `admin_audit_logs/{logId}`.
 * Server-only (Admin SDK; Firestore rules deny all client writes). Audit
 * failures never break the primary mutation — callers treat this as
 * best-effort but the write itself is a single atomic `set`.
 */
export async function writeAdminAuditLog(entry: AdminAuditEntry): Promise<boolean> {
  try {
    const db = getAdminFirestore();
    if (!db) return false;
    const ref = db.collection(ADMIN_AUDIT_LOG_COLLECTION).doc();
    await ref.set({
      actorUid: entry.actorUid,
      actorEmail: entry.actorEmail ?? null,
      actorRole: entry.actorRole ?? null,
      action: entry.action,
      targetType: entry.targetType ?? null,
      targetId: entry.targetId ?? null,
      details: entry.details ?? {},
      ipAddress: entry.ipAddress ?? null,
      createdAt: new Date().toISOString(),
    });
    return true;
  } catch {
    return false;
  }
}
