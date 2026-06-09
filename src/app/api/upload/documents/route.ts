/**
 * /api/upload/documents
 *
 * Unified document management endpoint for all roles.
 * Backed by Firestore (Firebase Admin SDK).
 *
 * POST   — register/update a document record after a successful upload
 * GET    — list documents for the authenticated user
 * DELETE — soft-delete (status=removed) a document record
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { verifyToken } from '@/lib/api-auth';

export const runtime  = 'nodejs';
export const dynamic  = 'force-dynamic';

const ROLE_DOC_TYPES: Record<string, string[]> = {
  driver:    ['id_front', 'id_back', 'license_front', 'license_back', 'insurance', 'vehicle_registration', 'vehicle_photo', 'profile_photo'],
  agent:     ['id_front', 'id_back', 'permit', 'profile_photo', 'certificate'],
  hotel:     ['business_license', 'property_photo', 'hero_photo', 'gallery', 'tax_cert'],
  agency:    ['registration_cert', 'tax_id', 'director_id', 'office_photo', 'logo'],
  sub_agent: ['id_front', 'id_back', 'appointment_letter', 'profile_photo'],
  vendor:    ['business_permit', 'profile_photo', 'hero_photo', 'menu_image', 'health_cert'],
  handyman:  ['id_front', 'id_back', 'skill_cert', 'profile_photo'],
  nanny:     ['id_front', 'id_back', 'health_cert', 'reference_letter', 'profile_photo'],
  user:      ['profile_photo', 'id_front', 'id_back'],
  admin:     ['profile_photo'],
};

const ALL_DOC_TYPES = new Set(Object.values(ROLE_DOC_TYPES).flat());

/* ── POST — register / upsert a document ──────────────────────────────── */
export async function POST(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  try {
    const body = await request.json();
    const { objectKey, fileUrl, docType, role, assetId, expiresAt } = body;

    if (!objectKey || !fileUrl || !docType || !role) {
      return NextResponse.json(
        { error: 'MISSING_PARAMS', message: 'objectKey, fileUrl, docType, and role are required.' },
        { status: 400 }
      );
    }

    const allowedTypes = ROLE_DOC_TYPES[role] ?? [];
    if (!allowedTypes.includes(docType) && !ALL_DOC_TYPES.has(docType)) {
      return NextResponse.json(
        { error: 'INVALID_DOC_TYPE', message: `"${docType}" is not valid for role "${role}".` },
        { status: 400 }
      );
    }

    const db = getAdminFirestore();
    if (!db) {
      return NextResponse.json({ error: 'DATABASE_UNAVAILABLE' }, { status: 503 });
    }

    const docId  = `${userId}_${role}_${docType}`;
    const docRef = db.collection('user_documents').doc(docId);
    const now    = new Date();

    const existing = await docRef.get();
    const record = {
      user_id:     userId,
      role,
      doc_type:    docType,
      object_key:  objectKey,
      file_url:    fileUrl,
      asset_id:    assetId || null,
      status:      'pending',
      expires_at:  expiresAt || null,
      updated_at:  now,
      ...(existing.exists ? {} : { uploaded_at: now }),
    };

    await docRef.set(record, { merge: true });

    return NextResponse.json({
      success:  true,
      document: { id: docId, ...record },
    });

  } catch (err: any) {
    console.error('[upload/documents] POST error:', err?.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

/* ── GET — list documents for user ─────────────────────────────────────── */
export async function GET(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  try {
    const { searchParams } = new URL(request.url);
    const role    = searchParams.get('role')    || undefined;
    const docType = searchParams.get('docType') || undefined;

    const db = getAdminFirestore();
    if (!db) {
      return NextResponse.json({ documents: [], docTypes: [] });
    }

    let query: FirebaseFirestore.Query = db
      .collection('user_documents')
      .where('user_id', '==', userId);

    if (role)    query = query.where('role',     '==', role);
    if (docType) query = query.where('doc_type', '==', docType);

    const snapshot  = await query.get();
    const documents = snapshot.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter((d: any) => d.status !== 'removed')
      .sort((a: any, b: any) => {
        const aTime = a.updated_at?.toDate?.()?.getTime() ?? 0;
        const bTime = b.updated_at?.toDate?.()?.getTime() ?? 0;
        return bTime - aTime;
      });

    return NextResponse.json({
      documents,
      docTypes: role ? (ROLE_DOC_TYPES[role] ?? []) : [],
    });

  } catch (err: any) {
    console.error('[upload/documents] GET error:', err?.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

/* ── DELETE — soft-delete a document ───────────────────────────────────── */
export async function DELETE(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  try {
    const { documentId } = await request.json();
    if (!documentId) {
      return NextResponse.json({ error: 'documentId required' }, { status: 400 });
    }

    const db = getAdminFirestore();
    if (!db) {
      return NextResponse.json({ error: 'DATABASE_UNAVAILABLE' }, { status: 503 });
    }

    const docRef = db.collection('user_documents').doc(documentId);
    const snap   = await docRef.get();

    if (!snap.exists) {
      return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
    }
    if ((snap.data() as any)?.user_id !== userId) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    await docRef.update({ status: 'removed', updated_at: new Date() });

    return NextResponse.json({ success: true });

  } catch (err: any) {
    console.error('[upload/documents] DELETE error:', err?.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function HEAD() {
  return NextResponse.json(ROLE_DOC_TYPES);
}
