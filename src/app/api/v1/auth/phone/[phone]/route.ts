/**
 * GET /api/v1/auth/phone/{phone}  —  Jarvis Bridge → Eatalyft user lookup
 *
 * The WhatsApp Bridge calls this on every inbound message to convert a raw
 * phone number into an authenticated user context before forwarding to
 * Jarvis core. Phone is normalised to the 237XXXXXXXXX form (no leading +,
 * no @c.us suffix) before the Firestore lookup.
 *
 * Response on hit:
 *   { user_id, role, firebase_uid, phone, displayName?, hasWallet }
 * Response on miss: 404 with { success:false, error:'unknown phone' }
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireJarvisKey } from '@/lib/jarvis-auth';
import { getDb } from '@/ai/firebase';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function normalisePhone(raw: string): string {
  return decodeURIComponent(raw)
    .trim()
    .replace(/@c\.us$/i, '')
    .replace(/^\+/, '')
    .replace(/[\s\-()]/g, '');
}

function phoneVariants(phone: string): string[] {
  const set = new Set<string>([phone, `+${phone}`]);
  if (phone.startsWith('237')) set.add(phone.slice(3));
  return Array.from(set);
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ phone: string }> },
) {
  const auth = requireJarvisKey(req);
  if (!auth.ok) return auth.response;

  const { phone: rawPhone } = await ctx.params;
  const phone = normalisePhone(rawPhone);
  if (!/^\d{8,15}$/.test(phone)) {
    return NextResponse.json(
      { success: false, error: 'Invalid phone format' },
      { status: 400 },
    );
  }

  try {
    const db = getDb();
    const usersCol = db.collection('users');
    const variants = phoneVariants(phone);

    let userDoc: FirebaseFirestore.QueryDocumentSnapshot | null = null;
    for (const v of variants) {
      const s = await usersCol.where('phoneNumber', '==', v).limit(1).get();
      if (!s.empty) { userDoc = s.docs[0]; break; }
    }
    if (!userDoc) {
      for (const v of variants) {
        const s = await usersCol.where('phone', '==', v).limit(1).get();
        if (!s.empty) { userDoc = s.docs[0]; break; }
      }
    }

    if (!userDoc) {
      return NextResponse.json(
        { success: false, error: 'unknown phone', phone },
        { status: 404 },
      );
    }

    const data = userDoc.data() as Record<string, unknown>;
    const role =
      (typeof data.role === 'string' && data.role) ||
      (Array.isArray(data.roles) && data.roles[0]) ||
      'user';

    let hasWallet = false;
    try {
      const walletSnap = await db.collection('wallets').doc(userDoc.id).get();
      hasWallet = walletSnap.exists;
    } catch { /* ignore */ }

    return NextResponse.json({
      success: true,
      user_id: userDoc.id,
      firebase_uid: userDoc.id,
      role,
      phone,
      displayName: data.displayName ?? data.name ?? null,
      hasWallet,
    });
  } catch (err) {
    logger.error('[v1/auth/phone] lookup failed', { extra: { error: err instanceof Error ? err.message : String(err) } });
    return NextResponse.json(
      { success: false, error: 'lookup failed' },
      { status: 500 },
    );
  }
}
