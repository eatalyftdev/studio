/**
 * @fileOverview POST /api/admin/whatsapp/broadcast
 *
 * Sends (or schedules) a WhatsApp broadcast to a resolved set of phone numbers.
 *
 * Body:
 *   {
 *     audience:        'riders' | 'drivers' | 'delivery_agents' | 'vendors' | 'handymen' | 'all' | 'csv'
 *     csvNumbers?:     string[]                       // when audience === 'csv'
 *     template?:       WaTemplate                     // named template key
 *     templateParams?: Record<string,string>
 *     customMessage?:  string                         // free text
 *     campaignName:    string
 *     scheduledAt?:    string                         // ISO datetime — defer send to this time
 *   }
 *
 * Response (immediate):  { success, sent, failed, total, campaignId }
 * Response (scheduled):  { success, scheduled: true, campaignId, scheduledAt }
 */

import { NextRequest, NextResponse } from 'next/server';
import { Timestamp }                  from 'firebase-admin/firestore';
import { getAdminFirestore }          from '@/lib/firebase-admin';
import { sendText, buildTemplateMessage } from '@/lib/meta-whatsapp';
import type { WaTemplate }            from '@/lib/meta-whatsapp';
import { corsHeaders, handleCors }    from '@/lib/api-auth';

export const runtime    = 'nodejs';
export const dynamic    = 'force-dynamic';
export const maxDuration = 300; // allow up to 5 min for large sends

/* ── Phone resolution ────────────────────────────────────────────────────── */

const COLLECTION_MAP: Record<string, string> = {
  riders:          'riders',
  drivers:         'drivers',
  delivery_agents: 'delivery_agents',
  vendors:         'vendors',
  handymen:        'handymen',
};
const ALL_COLLECTIONS = Object.values(COLLECTION_MAP);

async function resolvePhones(
  audience: string,
  csvNumbers: string[],
  db: FirebaseFirestore.Firestore,
): Promise<string[]> {
  if (audience === 'csv') {
    return csvNumbers.filter(n => /^237[2-9]\d{8}$/.test(n.trim())).map(n => n.trim());
  }
  const collections = audience === 'all'
    ? ALL_COLLECTIONS
    : [COLLECTION_MAP[audience]].filter(Boolean);

  const phones: Set<string> = new Set();
  for (const col of collections) {
    try {
      const snap = await db.collection(col)
        .where('status', '==', 'active')
        .select('phone')
        .limit(10_000)
        .get();
      snap.forEach(doc => {
        const phone = doc.data()?.phone as string | undefined;
        if (phone && /^237[2-9]\d{8}$/.test(phone)) phones.add(phone);
      });
    } catch { /* skip unavailable collections */ }
  }
  return Array.from(phones);
}

/* ── Core send loop (reused by scheduler job) ────────────────────────────── */

async function dispatchBroadcast(
  campaignRef: FirebaseFirestore.DocumentReference,
  phones: string[],
  message: string,
): Promise<{ sent: number; failed: number }> {
  let sent = 0, failed = 0;
  const BATCH    = 10;
  const DELAY_MS = 200; // ~50 msg/s — respects Meta rate limits

  for (let i = 0; i < phones.length; i += BATCH) {
    const chunk = phones.slice(i, i + BATCH);
    await Promise.all(chunk.map(async phone => {
      const result = await sendText(phone, message);
      if (result.success) sent++;
      else failed++;
    }));
    if (i + BATCH < phones.length) {
      await new Promise(r => setTimeout(r, DELAY_MS));
    }
  }

  await campaignRef.update({
    sent, failed,
    status:    'sent',
    sentAt:    Timestamp.now(),
    updatedAt: Timestamp.now(),
  });

  return { sent, failed };
}

/* ── Route handler ───────────────────────────────────────────────────────── */

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  const authHeader = request.headers.get('Authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  let body: {
    audience:        string;
    csvNumbers?:     string[];
    template?:       WaTemplate;
    templateParams?: Record<string, string>;
    customMessage?:  string;
    campaignName?:   string;
    scheduledAt?:    string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const {
    audience,
    csvNumbers     = [],
    template,
    templateParams = {},
    customMessage,
    campaignName   = 'WA Broadcast',
    scheduledAt,
  } = body;

  if (!audience) {
    return NextResponse.json({ error: 'audience is required' }, { status: 400 });
  }
  if (!template && !customMessage) {
    return NextResponse.json({ error: 'Either template or customMessage is required' }, { status: 400 });
  }

  const firestore = getAdminFirestore();
  if (!firestore) {
    return NextResponse.json({ error: 'Firestore unavailable' }, { status: 503 });
  }

  try {
    const { getAdminAuth } = await import('@/lib/firebase-admin');
    const auth = getAdminAuth();
    if (!auth) throw new Error('Auth not initialized');
    await auth.verifyIdToken(token);
  } catch {
    return NextResponse.json({ error: 'UNAUTHORIZED — invalid Firebase token' }, { status: 401 });
  }

  const message = template
    ? buildTemplateMessage(template, templateParams)
    : (customMessage || '');

  const origin = request.headers.get('origin');

  /* ── SCHEDULED SEND ────────────────────────────────────────────────────── */
  if (scheduledAt) {
    const schedDate = new Date(scheduledAt);
    if (isNaN(schedDate.getTime()) || schedDate <= new Date()) {
      return NextResponse.json({ error: 'scheduledAt must be a valid future datetime' }, { status: 400 });
    }

    const campaignRef = firestore.collection('wa_campaigns').doc();
    await campaignRef.set({
      campaignId:     campaignRef.id,
      campaignName,
      audience,
      csvNumbers,
      template:       template || null,
      templateParams: templateParams || {},
      customMessage:  customMessage || null,
      message:        message.slice(0, 1000),
      total:          0,
      sent:           0,
      failed:         0,
      status:         'scheduled',
      scheduledAt:    Timestamp.fromDate(schedDate),
      createdAt:      Timestamp.now(),
      updatedAt:      Timestamp.now(),
    });

    return NextResponse.json(
      { success: true, scheduled: true, campaignId: campaignRef.id, scheduledAt },
      { headers: corsHeaders(origin) },
    );
  }

  /* ── IMMEDIATE SEND ────────────────────────────────────────────────────── */
  const phones = await resolvePhones(audience, csvNumbers, firestore);
  if (phones.length === 0) {
    return NextResponse.json(
      { error: 'No valid phone numbers found for this audience' },
      { status: 422 },
    );
  }

  const campaignRef = firestore.collection('wa_campaigns').doc();
  await campaignRef.set({
    campaignId:     campaignRef.id,
    campaignName,
    audience,
    csvNumbers,
    template:       template || null,
    templateParams: templateParams || {},
    customMessage:  customMessage || null,
    message:        message.slice(0, 1000),
    total:          phones.length,
    sent:           0,
    failed:         0,
    status:         'sending',
    createdAt:      Timestamp.now(),
    updatedAt:      Timestamp.now(),
  });

  const { sent, failed } = await dispatchBroadcast(campaignRef, phones, message);

  return NextResponse.json(
    { success: true, sent, failed, total: phones.length, campaignId: campaignRef.id },
    { headers: corsHeaders(origin) },
  );
}

export function OPTIONS(request: NextRequest) {
  const origin = request.headers.get('origin');
  return new NextResponse(null, { status: 204, headers: corsHeaders(origin) });
}
