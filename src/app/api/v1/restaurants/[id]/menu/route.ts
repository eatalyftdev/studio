/**
 * GET /api/v1/restaurants/{id}/menu  —  Jarvis intent: RESTAURANT_MENU
 *
 * Real implementation: `menu` collection rows for the vendor, grouped by
 * category (mirrors the PWA restaurant page query).
 *
 * @security Bearer JARVIS_SERVICE_KEY
 */
import { NextRequest, NextResponse } from 'next/server';
import { guardJarvisRequest } from '@/lib/jarvis-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = guardJarvisRequest(req);
  if ('response' in a) return a.response;
  const { id } = await ctx.params;

  try {
    const { getDb } = await import('@/ai/firebase');
    const db = getDb();
    if (!db) return NextResponse.json({ success: false, error: 'DB_OFFLINE' }, { status: 503 });
    const [vendorSnap, menuSnap] = await Promise.all([
      db.collection('vendors').doc(id).get(),
      db.collection('menu').where('vendorId', '==', id).limit(100).get(),
    ]);
    if (!vendorSnap.exists) {
      return NextResponse.json({ success: false, error: 'NOT_FOUND' }, { status: 404 });
    }
    const v = vendorSnap.data() as Record<string, unknown>;
    const items = menuSnap.docs
      .filter((d) => d.id !== '_init')
      .map((d) => {
        const m = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          name: String(m.name || ''),
          price: Number(m.price ?? 0),
          category: String(m.category || 'General'),
          available: m.available !== false,
        };
      });
    const byCategory: Record<string, typeof items> = {};
    for (const it of items) {
      (byCategory[it.category] ||= []).push(it);
    }
    return NextResponse.json({
      success: true,
      intent: 'RESTAURANT_MENU',
      restaurant: { id, name: String(v.name || ''), isOpen: v.isOpen === true },
      menu: byCategory,
    });
  } catch (err) {
    return NextResponse.json(
      { success: false, error: 'MENU_FAILED', message: (err as Error)?.message },
      { status: 500 }
    );
  }
}
