export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';
import { withAdminAuth } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';
import { MODULE_DEFINITIONS } from '@/lib/modules-config';

async function emitModuleUpdate(slug: string, isActive: boolean) {
  const wsUrl = process.env.WEBSOCKET_URL || process.env.NEXT_PUBLIC_WS_URL;
  if (!wsUrl) return;
  const secret = process.env.WEBSOCKET_SECRET || '';
  try {
    await fetch(`${wsUrl}/internal/emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ws-secret': secret },
      body: JSON.stringify({ event: 'module:update', data: { slug, isActive } }),
    });
  } catch {
    /* Non-fatal — WebSocket emit is best-effort */
  }
}

export const POST = withAdminAuth(async (request: NextRequest, authCtx: any) => {
  const body = await request.json().catch(() => ({}));
  const { slug, isActive } = body as { slug: string; isActive: boolean };

  if (!slug || typeof isActive !== 'boolean') {
    return NextResponse.json(
      { error: 'INVALID_PAYLOAD', message: 'slug and isActive are required.' },
      { status: 400 }
    );
  }

  const validSlugs = MODULE_DEFINITIONS.map(m => m.slug);
  if (!validSlugs.includes(slug as any)) {
    return NextResponse.json(
      { error: 'UNKNOWN_MODULE', message: `Unknown module slug: ${slug}` },
      { status: 400 }
    );
  }

  const db = getDb();
  if (!db) {
    return NextResponse.json({ error: 'DB_UNAVAILABLE', message: 'Database not initialised.' }, { status: 503 });
  }

  const moduleRef = db.doc(`system/settings/modules/${slug}`);
  const def = MODULE_DEFINITIONS.find(m => m.slug === slug)!;

  await moduleRef.set(
    {
      slug,
      name: def.name,
      isActive,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: authCtx.uid,
    },
    { merge: true }
  );

  await db.collection('admin_logs').add({
    uid: authCtx.uid,
    action: 'module_toggle',
    module: slug,
    moduleName: def.name,
    isActive,
    timestamp: FieldValue.serverTimestamp(),
    ip: request.headers.get('x-forwarded-for') || 'unknown',
  });

  await emitModuleUpdate(slug, isActive);

  logger.info('[Modules] Toggle', { userId: authCtx.uid, extra: { slug, isActive } });

  return NextResponse.json({ success: true, slug, isActive });
}, 'settings');
