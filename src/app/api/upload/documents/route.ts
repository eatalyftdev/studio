/**
 * /api/upload/documents
 *
 * Unified document management endpoint for all roles:
 * driver, agent, hotel, agency, sub_agent, vendor, handyman, nanny, user
 *
 * POST — register/update a document record after a successful S3 upload
 * GET  — list documents for the authenticated user (optionally filtered by role/docType)
 * DELETE — soft-delete (status=removed) a document record
 *
 * Auth: Supabase JWT (Bearer) or Firebase ID token
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { verifyToken } from '@/lib/api-auth';

export const runtime  = 'nodejs';
export const dynamic  = 'force-dynamic';

// Allowed document types per role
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

// All doc types across all roles (for cross-role validation)
const ALL_DOC_TYPES = new Set(Object.values(ROLE_DOC_TYPES).flat());

/* ── POST — register a document ─────────────────────────────────────────── */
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

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'DATABASE_UNAVAILABLE' }, { status: 503 });
    }

    // Upsert: replace any existing document of the same type for this user+role
    const { data: existing } = await admin
      .from('user_documents')
      .select('id')
      .eq('user_id', userId)
      .eq('role', role)
      .eq('doc_type', docType)
      .maybeSingle();

    let docRecord;
    if (existing) {
      const { data } = await admin
        .from('user_documents')
        .update({
          object_key:  objectKey,
          file_url:    fileUrl,
          asset_id:    assetId || null,
          status:      'pending',
          expires_at:  expiresAt || null,
          updated_at:  new Date().toISOString(),
        })
        .eq('id', existing.id)
        .select()
        .single();
      docRecord = data;
    } else {
      const { data } = await admin
        .from('user_documents')
        .insert({
          user_id:     userId,
          role,
          doc_type:    docType,
          object_key:  objectKey,
          file_url:    fileUrl,
          asset_id:    assetId || null,
          status:      'pending',
          expires_at:  expiresAt || null,
        })
        .select()
        .single();
      docRecord = data;
    }

    // Confirm the asset in system_assets
    if (assetId && !assetId.startsWith('local_')) {
      await admin
        .from('system_assets')
        .update({ status: 'confirmed', confirmed_at: new Date().toISOString() })
        .eq('id', assetId);
    }

    // Sync profile photo to profiles table
    if (docType === 'profile_photo') {
      await admin
        .from('profiles')
        .update({
          avatar_url:        fileUrl,
          avatar_object_key: objectKey,
          updated_at:        new Date().toISOString(),
        })
        .eq('id', userId);
    }

    return NextResponse.json({ success: true, document: docRecord });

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

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'DATABASE_UNAVAILABLE' }, { status: 503 });
    }

    let query = admin
      .from('user_documents')
      .select('*')
      .eq('user_id', userId)
      .neq('status', 'removed')
      .order('uploaded_at', { ascending: false });

    if (role)    query = query.eq('role', role);
    if (docType) query = query.eq('doc_type', docType);

    const { data: documents, error } = await query;
    if (error) throw error;

    // For private documents, return the object_key so client can generate presigned GET URLs
    return NextResponse.json({
      documents: documents || [],
      docTypes:  role ? (ROLE_DOC_TYPES[role] ?? []) : [],
    });

  } catch (err: any) {
    console.error('[upload/documents] GET error:', err?.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

/* ── DELETE — remove a document record ─────────────────────────────────── */
export async function DELETE(request: NextRequest) {
  const authResult = await verifyToken(request);
  if ('error' in authResult) return authResult.error;
  const userId = authResult.decoded.uid;

  try {
    const { documentId } = await request.json();
    if (!documentId) {
      return NextResponse.json({ error: 'documentId required' }, { status: 400 });
    }

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'DATABASE_UNAVAILABLE' }, { status: 503 });
    }

    const { data: doc } = await admin
      .from('user_documents')
      .select('user_id')
      .eq('id', documentId)
      .single();

    if (!doc || doc.user_id !== userId) {
      return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
    }

    await admin.from('user_documents').update({ status: 'removed' }).eq('id', documentId);

    return NextResponse.json({ success: true });

  } catch (err: any) {
    console.error('[upload/documents] DELETE error:', err?.message);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

/* ── GET /api/upload/documents/types ───────────────────────────────────── */
export async function HEAD() {
  return NextResponse.json(ROLE_DOC_TYPES);
}
