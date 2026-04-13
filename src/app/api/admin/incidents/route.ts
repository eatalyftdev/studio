import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { logger } from '@/lib/server-logger';

export const dynamic = 'force-dynamic';

export type IncidentStatus = 'investigating' | 'identified' | 'monitoring' | 'resolved';
export type IncidentImpact = 'none' | 'minor' | 'major' | 'critical';

export interface IncidentUpdate {
    message: string;
    status: IncidentStatus;
    timestamp: number;
}

export interface Incident {
    id: string;
    title: string;
    description: string;
    status: IncidentStatus;
    impact: IncidentImpact;
    affectedServices: string[];
    updates: IncidentUpdate[];
    createdAt: number;
    updatedAt: number;
    resolvedAt?: number;
}

function incidentRef(id?: string) {
    const db = getDb();
    const col = db.collection('system').doc('settings').collection('incidents');
    return id ? col.doc(id) : col;
}

export const GET = withAdminAuth(async () => {
    const col = incidentRef() as FirebaseFirestore.CollectionReference;
    const snap = await col.orderBy('createdAt', 'desc').limit(50).get();
    const incidents = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ incidents });
}, 'settings');

export const POST = withAdminAuth(async (req: NextRequest, auth) => {
    let body: any;
    try { body = await req.json(); } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const { title, description, status = 'investigating', impact = 'minor', affectedServices = [] } = body;

    if (!title?.trim()) {
        return NextResponse.json({ error: 'title is required' }, { status: 400 });
    }

    const col = incidentRef() as FirebaseFirestore.CollectionReference;
    const now = Date.now();
    const firstUpdate: IncidentUpdate = {
        message: description || title,
        status,
        timestamp: now,
    };

    const ref = await col.add({
        title: title.trim(),
        description: description?.trim() || '',
        status,
        impact,
        affectedServices,
        updates: [firstUpdate],
        createdAt: now,
        updatedAt: now,
    });

    logger.info(`Incident created: ${title}`, { extra: { incidentId: ref.id, adminUid: auth.uid } });
    return NextResponse.json({ success: true, id: ref.id });
}, 'settings');

export const PATCH = withAdminAuth(async (req: NextRequest, auth) => {
    let body: any;
    try { body = await req.json(); } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    const { id, title, description, status, impact, affectedServices, update: updateMessage } = body;

    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

    const ref = incidentRef(id) as FirebaseFirestore.DocumentReference;
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: 'Incident not found' }, { status: 404 });

    const existing = snap.data() as Incident;
    const now = Date.now();
    const newUpdates = [...(existing.updates || [])];

    if (updateMessage?.trim()) {
        newUpdates.push({ message: updateMessage.trim(), status: status || existing.status, timestamp: now });
    }

    const patch: Record<string, any> = { updatedAt: now, updates: newUpdates };
    if (title !== undefined) patch.title = title;
    if (description !== undefined) patch.description = description;
    if (status !== undefined) patch.status = status;
    if (impact !== undefined) patch.impact = impact;
    if (affectedServices !== undefined) patch.affectedServices = affectedServices;
    if (status === 'resolved' && !existing.resolvedAt) patch.resolvedAt = now;

    await ref.update(patch);
    logger.info(`Incident updated: ${id}`, { extra: { adminUid: auth.uid, status } });
    return NextResponse.json({ success: true });
}, 'settings');

export const DELETE = withAdminAuth(async (req: NextRequest, auth) => {
    const id = req.nextUrl.searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

    const ref = incidentRef(id) as FirebaseFirestore.DocumentReference;
    const snap = await ref.get();
    if (!snap.exists) return NextResponse.json({ error: 'Incident not found' }, { status: 404 });

    await ref.delete();
    logger.info(`Incident deleted: ${id}`, { extra: { adminUid: auth.uid } });
    return NextResponse.json({ success: true });
}, 'settings');
