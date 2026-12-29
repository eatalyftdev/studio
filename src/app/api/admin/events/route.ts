import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth, type AuthContext } from '@/lib/api-auth';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';
import { getAdminFirestore } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Types for event data
export interface Event {
  id?: string;
  title: string;
  description?: string;
  tier: 'early_bird' | 'standard' | 'vip' | 'vvip';
  priceMinor: number;
  remainingInventory: number;
  totalInventory: number;
  active: boolean;
  category?: string;
  startDate?: string;
  endDate?: string;
  qrCode?: string;
  createdAt?: any;
  updatedAt?: any;
}

// In-memory/stub storage - in production this would be Firestore
const eventsStorage: Map<string, Event> = new Map();

export const GET = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  try {
    const db = getAdminFirestore();
    if (!db) {
      // Fallback to in-memory storage if Firestore unavailable
      const allEvents = [...eventsStorage.values()].map(e => ({
        id: e.id || '',
        ...e,
      }));
      return NextResponse.json({ events: allEvents });
    }

    const snapshot = await db.collection('events').get();
    const events = snapshot.docs.map(doc => {
      const data = doc.data() as { id?: string; [key: string]: unknown };
      return {
        id: doc.id,
        title: String(data.title),
        tier: data.tier as 'early_bird' | 'standard' | 'vip' | 'vvip',
        priceMinor: Number(data.priceMinor),
        remainingInventory: Number(data.remainingInventory),
        totalInventory: Number(data.totalInventory),
        active: data.active === true,
        category: data.category as string | undefined,
        startDate: data.startDate as string | undefined,
        endDate: data.endDate as string | undefined,
        qrCode: data.qrCode as string | undefined,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });

    return NextResponse.json({ events });
  } catch (err) {
    return NextResponse.json({ error: 'ADMIN_EVENTS_FAILED', message: (err as Error).message }, { status: 500 });
  }
}, 'content');

export const POST = withAdminAuth(async (request: NextRequest, auth: AuthContext) => {
  try {
    const body = await request.json();

    // Validate required fields
    if (!body.title || !body.tier || body.priceMinor === undefined || !body.totalInventory) {
      return NextResponse.json({ error: 'Missing required fields: title, tier, priceMinor, totalInventory', code: 'INVALID_REQUEST' }, { status: 400 });
    }

    const event: Event = {
      id: crypto.randomUUID(),
      title: String(body.title),
      description: body.description,
      tier: body.tier as 'early_bird' | 'standard' | 'vip' | 'vvip',
      priceMinor: Number(body.priceMinor ?? 0),
      remainingInventory: Number(body.remainingInventory ?? 0),
      totalInventory: Number(body.totalInventory ?? 0),
      active: body.active !== false, // default to true
      category: body.category as string | undefined,
      startDate: body.startDate as string | undefined,
      endDate: body.endDate as string | undefined,
      qrCode: body.qrCode as string | undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const db = getAdminFirestore();
    if (db) {
      await db.collection('events').doc(event.id!).set(event);
    } else {
      eventsStorage.set(event.id!, event);
    }

    // Audit log
    await writeAdminAuditLog({
      actorUid: auth.uid,
      actorEmail: auth.email ?? null,
      actorRole: auth.role ?? null,
      action: 'event.create',
      targetType: 'event',
      targetId: event.id,
      details: { tier: event.tier, priceMinor: event.priceMinor, title: event.title },
    });

    return NextResponse.json({ event });
  } catch (err) {
    return NextResponse.json({ error: 'ADMIN_EVENT_CREATE_FAILED', message: (err as Error).message }, { status: 500 });
  }
}, 'content');