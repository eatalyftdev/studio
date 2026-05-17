/**
 * GET /api/data/orders
 * Returns food_orders for the authenticated user.
 *
 * Role driver  → no results (not applicable)
 * Role vendor  → orders where vendorId == uid, ordered by orderDate desc
 * Role agent   → delivered orders where agentId == uid
 *
 * Auth: __eatalyft_session cookie.
 */

import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE } from '@/lib/session-jwt';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { queryFireCollection, type FireFilter } from '@/lib/fire-data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const cookieStore = await cookies();
  const session = await verifySession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session?.uid) {
    return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  }

  const db = getAdminFirestore();
  if (!db) {
    return NextResponse.json({ error: 'database_unavailable' }, { status: 503 });
  }

  const role = session.role ?? '';
  let filters: FireFilter[] = [];
  let orderField = 'orderDate';

  if (role === 'vendor') {
    filters = [{ field: 'vendorId', op: '==', value: session.uid }];
  } else if (role === 'agent' || role === 'delivery_agent') {
    filters = [
      { field: 'agentId', op: '==', value: session.uid },
      { field: 'status', op: '==', value: 'delivered' },
    ];
  } else {
    return NextResponse.json({ orders: [] });
  }

  try {
    const orders = await queryFireCollection(
      db,
      'food_orders',
      filters,
      { orderByField: orderField, orderDir: 'desc' },
    );
    return NextResponse.json({ orders });
  } catch (err: any) {
    console.error('[api/data/orders] error:', err?.message);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
}
