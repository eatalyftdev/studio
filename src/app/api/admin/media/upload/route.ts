import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { getDb } from '@/ai/firebase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_COLLECTIONS = new Set([
  'system_assets', 'dashboard_ads', 'promo_codes', 'users', 'vendors',
  'agencies', 'hotels', 'handymen', 'nannies', 'travel_deals', 'partners',
]);
const ALLOWED_FIELDS = new Set(['imageUrl', 'logoUrl', 'fileUrl', 'coverImageUrl', 'avatarUrl']);
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'application/pdf']);
const MAX_BYTES = 10 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const { requireAdmin } = await import('@/lib/api-auth');
  const auth = await requireAdmin(request);
  if ('error' in auth) return auth.error;

  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'file is required' }, { status: 400 });
  if (!ALLOWED_TYPES.has(file.type)) return NextResponse.json({ error: 'Unsupported file type' }, { status: 415 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'File exceeds 10 MB limit' }, { status: 413 });

  const folder = String(form.get('folder') || 'general').replace(/[^a-zA-Z0-9/_-]/g, '').replace(/^\/+|\/+$/g, '') || 'general';
  const firestoreCollection = String(form.get('firestoreCollection') || '');
  const firestoreDocId = String(form.get('firestoreDocId') || '');
  const firestoreField = String(form.get('firestoreField') || '');
  if (firestoreCollection && (!ALLOWED_COLLECTIONS.has(firestoreCollection) || !firestoreDocId || !ALLOWED_FIELDS.has(firestoreField))) {
    return NextResponse.json({ error: 'Invalid Firestore synchronization target' }, { status: 400 });
  }

  const supabase = getAdminClient();
  if (!supabase) return NextResponse.json({ error: 'Supabase storage is not configured' }, { status: 503 });

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectKey = `${folder}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const upload = await supabase.storage.from('media').upload(objectKey, buffer, {
    contentType: file.type,
    cacheControl: '3600',
    upsert: false,
  });
  if (upload.error) return NextResponse.json({ error: upload.error.message }, { status: 502 });

  const publicUrl = supabase.storage.from('media').getPublicUrl(objectKey).data.publicUrl;
  const metadata = {
    bucket_id: 'media', object_key: objectKey, public_url: publicUrl,
    original_name: file.name, mime_type: file.type, size_bytes: file.size,
    folder, owner_uid: auth.uid,
    firestore_collection: firestoreCollection || null,
    firestore_doc_id: firestoreDocId || null,
    firestore_field: firestoreField || null,
  };
  const metadataInsert = await supabase.from('media_assets').insert(metadata);
  if (metadataInsert.error) {
    await supabase.storage.from('media').remove([objectKey]);
    return NextResponse.json({ error: metadataInsert.error.message }, { status: 502 });
  }

  if (firestoreCollection) {
    const db = getDb();
    if (!db) return NextResponse.json({ error: 'Firestore Admin is not configured', publicUrl, objectKey }, { status: 503 });
    await db.collection(firestoreCollection).doc(firestoreDocId).set({ [firestoreField]: publicUrl, mediaObjectKey: objectKey, updatedAt: new Date() }, { merge: true });
  }

  return NextResponse.json({ publicUrl, objectKey, bucket: 'media', synchronized: Boolean(firestoreCollection) }, { status: 201 });
}
