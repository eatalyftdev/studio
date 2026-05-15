/**
 * GET /api/admin/whatsapp/messages
 *
 * Returns paginated WhatsApp message log from Firestore `whatsapp_messages`.
 *
 * Query params:
 *   limit          — max rows (default 100)
 *   direction      — 'inbound' | 'outbound'
 *   status         — 'queued' | 'sent' | 'delivered' | 'read' | 'failed'
 *   relatedService — service type filter
 *   phone          — filter by fromNumber or toNumber (prefix search)
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withAdminAuth(async (req: NextRequest): Promise<NextResponse> => {
  const p = req.nextUrl.searchParams;
  const limit   = Math.min(Number(p.get('limit') ?? 100), 500);
  const dir     = p.get('direction');
  const status  = p.get('status');
  const service = p.get('relatedService');
  const phone   = p.get('phone')?.trim();

  try {
    const { getAdminFirestore, isAdminConfigured } = await import('@/lib/firebase-admin');
    if (!isAdminConfigured()) return NextResponse.json({ messages: [] });
    const { Timestamp } = await import('firebase-admin/firestore');
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ messages: [] });

    let q: FirebaseFirestore.Query = db.collection('whatsapp_messages').orderBy('createdAt', 'desc').limit(limit);
    if (dir)     q = q.where('direction', '==', dir);
    if (status)  q = q.where('status', '==', status);
    if (service) q = q.where('relatedService', '==', service);

    const snap = await q.get();
    let messages = snap.docs.map(d => {
      const data = d.data();
      // Serialize Timestamp → ISO string for JSON
      const createdAt = data.createdAt?.toDate?.()?.toISOString?.() ?? data.createdAt ?? null;
      const updatedAt = data.updatedAt?.toDate?.()?.toISOString?.() ?? data.updatedAt ?? null;
      return { id: d.id, ...data, createdAt, updatedAt };
    });

    // Client-side phone filter (Firestore doesn't support OR queries easily)
    if (phone) {
      messages = messages.filter((m: any) =>
        String(m.fromNumber ?? '').includes(phone) ||
        String(m.toNumber ?? '').includes(phone),
      );
    }

    return NextResponse.json({ messages, total: messages.length });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return NextResponse.json({ messages: [], error: msg }, { status: 500 });
  }
}, 'settings');
