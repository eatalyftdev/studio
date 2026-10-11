import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Gift card product shape (Firestore `gift_cards` collection).
 * Public consumers only ever see the whitelisted fields returned by
 * GET /api/gift-cards — cost/supplier columns must never be added here
 * without updating that allowlist too.
 */
export interface GiftCardDoc {
  id: string;
  brand: string;
  category: 'Entertainment' | 'Gaming' | 'Lifestyle' | 'Shopping';
  gradient: string;
  denominations: number[];
  blurb: string;
  popular?: boolean;
  imageUrl?: string;
  currency?: string;
  isActive: boolean;
  sortOrder?: number;
  updatedAt?: unknown;
  updatedBy?: string;
}

const VALID_CATEGORIES = ['Entertainment', 'Gaming', 'Lifestyle', 'Shopping'] as const;

function validateProduct(body: any): string | null {
  if (!body || typeof body !== 'object') return 'object body required';
  if (!body.id || typeof body.id !== 'string') return 'id (string) required';
  if (!body.brand || typeof body.brand !== 'string') return 'brand (string) required';
  if (!VALID_CATEGORIES.includes(body.category)) return `category must be one of ${VALID_CATEGORIES.join(', ')}`;
  if (!Array.isArray(body.denominations) || !body.denominations.every((n: unknown) => typeof n === 'number' && n > 0)) {
    return 'denominations must be a non-empty array of positive numbers';
  }
  if (body.imageUrl !== undefined && typeof body.imageUrl !== 'string') return 'imageUrl must be a string';
  if (body.currency !== undefined && typeof body.currency !== 'string') return 'currency must be a string';
  return null;
}

/**
 * GET /api/admin/gift-cards
 * Full catalog including inactive (admin view).
 */
export const GET = withAuth(async () => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  const snap = await db.collection('gift_cards').orderBy('sortOrder').get();
  const products = snap.docs
    .filter((d) => d.id !== '_init')
    .map((d) => ({ id: d.id, ...d.data() }));

  return NextResponse.json({ products });
}, { requireRole: 'admin' });

/**
 * PATCH /api/admin/gift-cards
 * Create or update one product. Body: GiftCardDoc (id required).
 */
export const PATCH = withAuth(async (req: NextRequest, decoded) => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  let body: any = {};
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const err = validateProduct(body);
  if (err) return NextResponse.json({ error: err }, { status: 400 });

  const { id, ...rest } = body;
  await db.collection('gift_cards').doc(id).set({
    ...rest,
    id,
    isActive: body.isActive ?? true,
    currency: body.currency ?? 'XAF',
    updatedBy: decoded.uid,
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  return NextResponse.json({ success: true, id });
}, { requireRole: 'admin' });

/**
 * DELETE /api/admin/gift-cards?key=<id>
 * Soft-delete (set isActive=false) — history and past orders keep resolving.
 */
export const DELETE = withAuth(async (req: NextRequest, decoded) => {
  const db = getDb();
  if (!db) return NextResponse.json({ error: 'DB_UNAVAILABLE' }, { status: 503 });

  const key = req.nextUrl.searchParams.get('key');
  if (!key) return NextResponse.json({ error: 'key param required' }, { status: 400 });

  await db.collection('gift_cards').doc(key).set(
    { isActive: false, updatedBy: decoded.uid, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  return NextResponse.json({ success: true });
}, { requireRole: 'admin' });
