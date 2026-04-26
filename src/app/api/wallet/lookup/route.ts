/**
 * @fileOverview POST /api/wallet/lookup
 *
 * Resolves a recipient identifier (phone number or email) to a verified
 * EataPay user so the sender can confirm who they are paying before
 * the transfer runs. Returns minimal public profile fields only.
 *
 * Body: { identifier: string }
 *
 * @security Firebase Bearer token required. Caller's own UID is excluded
 * from results so users can't accidentally send money to themselves.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { verifyToken, getClientIp, serverRateLimit, rateLimitResponse } from '@/lib/api-auth';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BodySchema = z.object({
  identifier: z.string().trim().min(3, 'Identifiant trop court').max(128, 'Identifiant trop long'),
});

function normalizePhone(raw: string): string[] {
  const digits = raw.replace(/[^\d+]/g, '');
  const variants = new Set<string>([digits]);
  if (digits.startsWith('+')) {
    variants.add(digits.slice(1));
  } else {
    variants.add(`+${digits}`);
    if (digits.startsWith('237')) {
      variants.add(`+${digits}`);
    } else {
      variants.add(`+237${digits}`);
      variants.add(`237${digits}`);
    }
  }
  return Array.from(variants);
}

export async function POST(request: NextRequest) {
  const ip = getClientIp(request);
  const rl = serverRateLimit(ip, '/api/wallet/lookup', 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const auth = await verifyToken(request);
  if ('error' in auth) return auth.error;
  const callerUid = auth.decoded.uid;

  let raw: unknown;
  try { raw = await request.json(); } catch {
    return NextResponse.json({ error: 'Corps JSON invalide' }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Paramètres invalides' }, { status: 400 });
  }

  const identifier = parsed.data.identifier.trim();
  const isEmail = identifier.includes('@');

  try {
    const db = getDb();
    if (!db) return NextResponse.json({ error: 'DB_OFFLINE' }, { status: 503 });

    const usersCol = db.collection('users');
    let snapshot: FirebaseFirestore.QuerySnapshot | null = null;

    if (isEmail) {
      snapshot = await usersCol.where('email', '==', identifier.toLowerCase()).limit(1).get();
      if (snapshot.empty) {
        snapshot = await usersCol.where('email', '==', identifier).limit(1).get();
      }
    } else {
      const phoneVariants = normalizePhone(identifier);
      for (const variant of phoneVariants) {
        const s = await usersCol.where('phoneNumber', '==', variant).limit(1).get();
        if (!s.empty) { snapshot = s; break; }
        const s2 = await usersCol.where('phone', '==', variant).limit(1).get();
        if (!s2.empty) { snapshot = s2; break; }
      }
    }

    if (!snapshot || snapshot.empty) {
      return NextResponse.json({ error: 'NOT_FOUND', message: 'Aucun utilisateur trouvé.' }, { status: 404 });
    }

    const doc = snapshot.docs[0];
    const data = doc.data();

    if (doc.id === callerUid) {
      return NextResponse.json({ error: 'SELF_TRANSFER', message: 'Vous ne pouvez pas vous envoyer de l\'argent.' }, { status: 400 });
    }

    return NextResponse.json({
      uid: doc.id,
      displayName: data.displayName || data.name || 'EataLyft User',
      photoURL: data.photoURL || null,
      maskedPhone: data.phoneNumber ? maskPhone(data.phoneNumber) : null,
      maskedEmail: data.email ? maskEmail(data.email) : null,
      verified: data.emailVerified || data.phoneVerified || false,
    });
  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'Recherche échouée.' }, { status: 500 });
  }
}

function maskPhone(p: string): string {
  if (p.length <= 4) return p;
  return `${p.slice(0, 4)}••••${p.slice(-2)}`;
}

function maskEmail(e: string): string {
  const [user, domain] = e.split('@');
  if (!user || !domain) return e;
  return `${user.slice(0, 2)}••••@${domain}`;
}
