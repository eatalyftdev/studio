/**
 * /api/fx/preference — Per-user display-currency preference (signed-in users).
 *
 *   GET  — current preference (Firestore wins, Supabase mirror as fallback).
 *   POST — save preference { currency, detectedCountry?, selectedManually? }.
 *          Writes Firestore `users/{uid}/currency/settings` (owner-writable per
 *          rules) AND the Supabase `user_currency_preferences` mirror.
 *
 * Auth: any Firebase-signed-in user (verifyToken). Guests keep a localStorage
 * preference client-side and never call this route.
 */
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp, handleCors, rateLimitResponse, serverRateLimit, verifyToken } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { loadCurrencyCatalog } from '@/lib/fx/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PreferenceBody = z.object({
  currency: z.string().length(3),
  detectedCountry: z.string().length(2).optional(),
  selectedManually: z.boolean().optional(),
});

async function readPreference(uid: string) {
  // Firestore first (authoritative).
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('users').doc(uid).collection('currency').doc('settings').get();
      if (snap.exists) {
        const d = snap.data()!;
        return {
          displayCurrency: String(d.displayCurrency ?? d.display_currency ?? 'XAF'),
          detectedCountry: (d.detectedCountry ?? d.detected_country ?? null) as string | null,
          selectedManually: Boolean(d.selectedManually ?? d.selected_manually ?? false),
          source: 'firestore',
        };
      }
    }
  } catch {
    // fall through to mirror
  }
  try {
    const { data } = await supabaseAdmin
      .from('user_currency_preferences')
      .select('display_currency, detected_country, selected_manually')
      .eq('user_id', uid)
      .maybeSingle();
    const row = data as { display_currency: string; detected_country: string | null; selected_manually: boolean } | null;
    if (row) {
      return {
        displayCurrency: row.display_currency,
        detectedCountry: row.detected_country,
        selectedManually: row.selected_manually,
        source: 'supabase',
      };
    }
  } catch {
    // no preference stored
  }
  return null;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/fx/preference', 60, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;

  const preference = await readPreference(tokenResult.decoded.uid);
  return NextResponse.json({ preference });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const ip = getClientIp(request);
  const { allowed, resetAt } = serverRateLimit(ip, '/api/fx/preference', 30, 60_000);
  if (!allowed) return rateLimitResponse(resetAt);

  const tokenResult = await verifyToken(request);
  if ('error' in tokenResult) return tokenResult.error;
  const uid = tokenResult.decoded.uid;

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected JSON { currency, detectedCountry?, selectedManually? }.' }, { status: 400 });
  }
  const parsed = PreferenceBody.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: 'INVALID_BODY', message: 'Expected { currency (3-letter), detectedCountry?, selectedManually? }.' }, { status: 400 });
  }
  const body = parsed.data;
  const code = body.currency.toUpperCase();

  // Reject unknown/inactive currencies against the catalog.
  try {
    const catalog = await loadCurrencyCatalog();
    if (catalog.length > 0 && !catalog.some((c) => c.code === code && c.isSelectable)) {
      return NextResponse.json({ error: 'UNKNOWN_CURRENCY', message: `Currency not selectable: ${code}.` }, { status: 400 });
    }
  } catch {
    // catalog unreachable — accept and let the mirror FK decide
  }

  const nowIso = new Date().toISOString();
  const doc = {
    displayCurrency: code,
    detectedCountry: body.detectedCountry?.toUpperCase() ?? null,
    selectedManually: body.selectedManually ?? true,
    updatedAt: nowIso,
  };

  try {
    const db = getAdminFirestore();
    if (db) {
      await db.collection('users').doc(uid).collection('currency').doc('settings').set(doc, { merge: true });
    }
  } catch (err) {
    return NextResponse.json({ error: 'STORE_FAILED', message: (err as Error)?.message ?? 'Could not save preference.' }, { status: 500 });
  }

  try {
    await supabaseAdmin.from('user_currency_preferences').upsert(
      {
        user_id: uid,
        display_currency: code,
        detected_country: doc.detectedCountry,
        selected_manually: doc.selectedManually,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' },
    );
  } catch (err) {
    // Mirror failure is non-fatal — Firestore is authoritative.
    // eslint-disable-next-line no-console
    console.warn('[fx] Preference Supabase mirror failed:', (err as Error)?.message);
  }

  return NextResponse.json({ saved: true, preference: { ...doc, source: 'firestore' } });
}
