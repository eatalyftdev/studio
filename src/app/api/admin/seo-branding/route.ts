import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';
import { requireWebPermission } from '@/lib/auth/web-session';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';
import { uploadFile, getPublicUrl, type StorageBucket } from '@/lib/supabase/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE_MB = 5;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml', 'image/avif']);

const ASSET_TYPE_SCHEMA = z.enum(['logo', 'favicon', 'ogImage']);

export async function POST(request: NextRequest) {
  const gate = await requireWebPermission(request, 'seo-branding.write');
  if (gate.error) return gate.error;
  const { auth } = gate;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: 'INVALID_FORM_DATA' }, { status: 400 });
  }

  const file = formData.get('file') as File | null;
  const assetTypeRaw = formData.get('assetType') as string | null;

  if (!file) {
    return NextResponse.json({ error: 'MISSING_FILE' }, { status: 400 });
  }
  if (!assetTypeRaw || !ASSET_TYPE_SCHEMA.safeParse(assetTypeRaw).success) {
    return NextResponse.json({ error: 'INVALID_ASSET_TYPE' }, { status: 400 });
  }
  const assetType = assetTypeRaw as z.infer<typeof ASSET_TYPE_SCHEMA>;

  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json(
      { error: 'UNSAFE_MIME_TYPE', allowed: [...ALLOWED_MIME] },
      { status: 415 },
    );
  }

  const sizeMB = file.size / (1024 * 1024);
  if (sizeMB > MAX_FILE_SIZE_MB) {
    return NextResponse.json(
      { error: 'FILE_TOO_LARGE', maxMB: MAX_FILE_SIZE_MB },
      { status: 413 },
    );
  }

  const ext = file.name.split('.').pop() ?? 'bin';
  const uuid = crypto.randomUUID();
  const path = `branding/${assetType}/${uuid}.${ext}`;

  try {
    await uploadFile('branding' as StorageBucket, path, file, file.type);
    const publicUrl = getPublicUrl('branding' as StorageBucket, path);

    await writeAdminAuditLog({
      actorUid: auth.uid,
      actorEmail: undefined,
      actorRole: auth.role,
      action: 'SEO_BRANDING_UPLOAD',
      targetType: 'branding',
      targetId: assetType,
      details: {
        path,
        publicUrl,
        mimeType: file.type,
        sizeBytes: file.size,
        fileName: file.name,
      },
      ipAddress: request.headers.get('x-forwarded-for') ?? null,
    });

    revalidateTag('seo-config');

    return NextResponse.json({
      success: true,
      assetType,
      path,
      publicUrl,
      sizeBytes: file.size,
      mimeType: file.type,
    });
  } catch (error: any) {
    console.error('[/api/admin/seo-branding] upload failed:', error?.message ?? 'unknown');
    return NextResponse.json({ error: 'UPLOAD_FAILED' }, { status: 503 });
  }
}
