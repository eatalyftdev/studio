/**
 * POST /api/admin/whatsapp/seed-templates
 *
 * Admin-only: seeds all WhatsApp template definitions into Firestore.
 * Safe to call multiple times (idempotent — skips existing templates).
 */

import { NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { seedTemplates } from '@/lib/whatsapp/templates';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = withAdminAuth(async (): Promise<NextResponse> => {
  const result = await seedTemplates();
  return NextResponse.json({
    ok: result.errors.length === 0,
    seeded: result.seeded,
    errors: result.errors,
  });
}, 'settings');
