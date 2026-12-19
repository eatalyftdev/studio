/**
 * POST /api/listings/photos — owner photo upload (Phase 4).
 * Body: { listingId?, filename, contentType, dataBase64, order?, caption?, alt? }.
 * Realtor-only, ≤5MB, jpeg/png/webp, cap from app_settings listing_photo_cap
 * (default 20). Uploads via Firebase Storage; returns the URL for the wizard
 * to attach. No direct client bucket writes, ever.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { requireRealtor, ListingError } from '@/lib/listings';
import { uploadFile, getPublicUrl } from '@/lib/supabase/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 5 * 1024 * 1024;

const BodySchema = z.object({
  listingId: z.string().uuid().optional(),
  filename: z.string().min(1).max(120),
  contentType: z.string().min(1).max(60),
  dataBase64: z.string().min(100).max(MAX_BYTES * 1.4),
  order: z.number().int().min(0).max(40).optional(),
  caption: z.string().max(140).optional(),
  alt: z.string().max(140).optional(),
});

async function photoCap(): Promise<number> {
  try {
    const db = getAdminFirestore();
    if (!db) return 20;
    const snap = await db.collection('system').doc('app_settings').get();
    if (!snap.exists) return 20;
    const data = snap.data() as Record<string, unknown> | undefined;
    const n = Number(data?.['listing_photo_cap'] ?? 20);
    return Number.isFinite(n) ? Math.min(Math.max(Math.floor(n), 1), 40) : 20;
  } catch {
    return 20;
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;
  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/listings/photos', 10, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);
  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  const b = parsed.data;
  if (!ALLOWED.has(b.contentType)) return NextResponse.json({ error: 'BAD_MIME' }, { status: 400 });

  try {
    await requireRealtor(uid);
    const cap = await photoCap();
    if (b.listingId) {
      const db = getAdminFirestore();
      if (db) {
        const listingSnap = await db.collection('listings').doc(b.listingId).get();
        if (!listingSnap.exists) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
        const l = listingSnap.data() as { owner_uid: string; photos: unknown[] } | undefined;
        if (!l || l.owner_uid !== uid) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
        if (l.photos.length >= cap) return NextResponse.json({ error: 'PHOTO_CAP', message: `Max ${cap} photos per listing.` }, { status: 422 });
      }
    }

    const buf = Buffer.from(b.dataBase64, 'base64');
    if (buf.length > MAX_BYTES) return NextResponse.json({ error: 'TOO_LARGE' }, { status: 413 });
    const ext = b.contentType === 'image/png' ? 'png' : b.contentType === 'image/webp' ? 'webp' : 'jpg';
    const path = `${uid}/${b.listingId ?? 'drafts'}/${randomUUID()}.${ext}`;
    await uploadFile('listing-photos', path, buf as unknown as ArrayBuffer, b.contentType);
    const url = getPublicUrl('listing-photos', path);
    return NextResponse.json({
      success: true,
      url,
      order: b.order ?? 0,
      caption: b.caption ?? '',
      alt: b.alt ?? '',
    });
  } catch (err) {
    if (err instanceof ListingError) return NextResponse.json({ error: err.code, message: err.message }, { status: err.status });
    return NextResponse.json({ error: 'UPLOAD_FAILED', message: (err as Error)?.message }, { status: 500 });
  }
}
