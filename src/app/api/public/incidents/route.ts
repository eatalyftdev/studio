import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const { getDb } = await import('@/ai/firebase');
        const db = getDb();
        const col = db.collection('system').doc('settings').collection('incidents');
        const snap = await col.orderBy('createdAt', 'desc').limit(20).get();
        const incidents = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const activeIncidents = incidents.filter((i: any) => i.status !== 'resolved');
        return NextResponse.json(
            { incidents, activeCount: activeIncidents.length },
            { headers: { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=60' } }
        );
    } catch {
        return NextResponse.json(
            { incidents: [], activeCount: 0, error: 'Unable to load incidents' },
            { status: 200 }
        );
    }
}
