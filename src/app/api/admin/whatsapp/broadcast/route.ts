/**
 * @fileOverview POST /api/admin/whatsapp/broadcast
 *
 * Sends a WhatsApp broadcast to a resolved set of phone numbers.
 * Recipients can come from:
 *   - A Firestore collection (riders, drivers, delivery_agents, vendors, handymen, all)
 *   - A manual CSV list of numbers passed in the request body
 *
 * Body:
 *   {
 *     audience: 'riders' | 'drivers' | 'delivery_agents' | 'vendors' | 'handymen' | 'all' | 'csv',
 *     csvNumbers?: string[],        // used when audience === 'csv'
 *     template?: WaTemplate,        // named template key
 *     templateParams?: Record<string,string>,
 *     customMessage?: string,       // free text (used if template not set)
 *     campaignName: string,
 *   }
 *
 * Response:
 *   { success, sent, failed, total, campaignId }
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { sendText, buildTemplateMessage } from '@/lib/meta-whatsapp';
import type { WaTemplate } from '@/lib/meta-whatsapp';
import { corsHeaders, handleCors } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300; // allow up to 5 min for large sends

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
  firestore: FirebaseFirestore.Firestore,
): Promise<string[]> {
  if (audience === 'csv') {
    return csvNumbers.filter(n => /^237[2-9]\d{8}$/.test(n.trim())).map(n => n.trim());
  }

  const collections = audience === 'all' ? ALL_COLLECTIONS : [COLLECTION_MAP[audience]].filter(Boolean);
  const phones: Set<string> = new Set();

  for (const col of collections) {
    try {
      const snap = await firestore.collection(col)
        .where('status', '==', 'active')
        .select('phone')
        .limit(10_000)
        .get();
      snap.forEach(doc => {
        const phone = doc.data()?.phone as string | undefined;
        if (phone && /^237[2-9]\d{8}$/.test(phone)) phones.add(phone);
      });
    } catch {
      // skip unavailable collections
    }
  }

  return Array.from(phones);
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const preflight = handleCors(request);
  if (preflight) return preflight;

  // Admin Firebase token check
  const authHeader = request.headers.get('Authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  let body: {
    audience: string;
    csvNumbers?: string[];
    template?: WaTemplate;
    templateParams?: Record<string, string>;
    customMessage?: string;
    campaignName?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { audience, csvNumbers = [], template, templateParams = {}, customMessage, campaignName = 'WA Broadcast' } = body;

  if (!audience) {
    return NextResponse.json({ error: 'audience is required' }, { status: 400 });
  }
  if (!template && !customMessage) {
    return NextResponse.json({ error: 'Either template or customMessage is required' }, { status: 400 });
  }

  let firestore: FirebaseFirestore.Firestore;
  try {
    firestore = getAdminFirestore();
  } catch {
    return NextResponse.json({ error: 'Firestore unavailable' }, { status: 503 });
  }

  // Verify admin token via Firebase Admin
  try {
    const { getAdminAuth } = await import('@/lib/firebase-admin');
    await getAdminAuth().verifyIdToken(token);
  } catch {
    return NextResponse.json({ error: 'UNAUTHORIZED — invalid Firebase token' }, { status: 401 });
  }

  const phones = await resolvePhones(audience, csvNumbers, firestore);
  if (phones.length === 0) {
    return NextResponse.json({ error: 'No valid phone numbers found for this audience' }, { status: 422 });
  }

  const message = template
    ? buildTemplateMessage(template, templateParams)
    : (customMessage || '');

  // Save campaign record before sending
  const campaignRef = firestore.collection('wa_campaigns').doc();
  await campaignRef.set({
    campaignId:   campaignRef.id,
    campaignName,
    audience,
    template:     template || null,
    message:      message.slice(0, 1000),
    total:        phones.length,
    sent:         0,
    failed:       0,
    status:       'sending',
    createdAt:    new Date(),
    updatedAt:    new Date(),
  });

  // Send in controlled batches of 10 (respect Meta rate limits)
  let sent = 0;
  let failed = 0;

  const BATCH = 10;
  const DELAY_MS = 200; // 200 ms between batches ≈ 50 msg/s

  for (let i = 0; i < phones.length; i += BATCH) {
    const chunk = phones.slice(i, i + BATCH);
    await Promise.all(
      chunk.map(async phone => {
        const result = await sendText(phone, message);
        if (result.success) sent++;
        else failed++;
      })
    );
    if (i + BATCH < phones.length) {
      await new Promise(r => setTimeout(r, DELAY_MS));
    }
  }

  // Update campaign record
  await campaignRef.update({
    sent,
    failed,
    status:    'sent',
    updatedAt: new Date(),
    sentAt:    new Date(),
  });

  const origin = request.headers.get('origin');
  return NextResponse.json(
    { success: true, sent, failed, total: phones.length, campaignId: campaignRef.id },
    { headers: corsHeaders(origin) }
  );
}

export function OPTIONS(request: NextRequest) {
  const origin = request.headers.get('origin');
  return new NextResponse(null, { status: 204, headers: corsHeaders(origin) });
}
