'use server';

import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getDb } from '@/ai/firebase';
import { FieldValue } from 'firebase-admin/firestore';

export const dynamic = 'force-dynamic';

const ALL_PATHS = [
  '/',
  '/blog',
  '/faq',
  '/about',
  '/services',
  '/privacy',
  '/terms',
  '/rides',
  '/food',
  '/delivery',
  '/travel',
  '/hotels',
  '/handyman',
  '/nanny',
  '/logistics',
  '/dashboard',
  '/admin',
];

const ALL_TAGS = [
  'seo-config',
  'system-config',
  'promotions',
  'vendors',
  'hotels',
  'rides',
  'blog',
];

async function emitToAllClients(event: string, data: object) {
  const wsUrl = process.env.WEBSOCKET_URL || process.env.NEXT_PUBLIC_WS_URL;
  if (!wsUrl) return;
  const secret = process.env.WEBSOCKET_SECRET || 'eatalyft-ws-secret';
  try {
    await fetch(`${wsUrl}/internal/emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-ws-secret': secret },
      body: JSON.stringify({ event, data }),
    });
  } catch {
    // Non-fatal
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const triggeredBy: string = body.triggeredBy || 'admin';
    const note: string = body.note || 'Manual flush from admin panel';
    const scope: string[] = body.scope || ['all'];

    const results: Record<string, string> = {};
    const startedAt = Date.now();

    // ── 1. Revalidate Next.js ISR paths ───────────────────────────────────
    const pathsToFlush = scope.includes('all') ? ALL_PATHS : scope;
    for (const path of pathsToFlush) {
      try {
        revalidatePath(path);
        results[`path:${path}`] = 'ok';
      } catch {
        results[`path:${path}`] = 'skipped';
      }
    }

    // ── 2. Revalidate cache tags ───────────────────────────────────────────
    for (const tag of ALL_TAGS) {
      try {
        revalidateTag(tag);
        results[`tag:${tag}`] = 'ok';
      } catch {
        results[`tag:${tag}`] = 'skipped';
      }
    }

    // ── 3. Increment global app version in Firestore ───────────────────────
    let nextVersion = 1;
    const db = getDb();
    if (db) {
      const configRef = db.doc('system/config');
      const snap = await configRef.get();
      const currentVersion: number = snap.exists ? (snap.data()?.appVersion ?? 0) : 0;
      nextVersion = currentVersion + 1;

      await configRef.set(
        {
          appVersion: nextVersion,
          lastFlush: Date.now(),
          lastFlushNote: note,
          triggeredBy,
        },
        { merge: true }
      );

      // ── 4. Audit log ────────────────────────────────────────────────────
      await db.collection('admin_logs').add({
        action: 'FULL_FLUSH',
        version: nextVersion,
        triggeredBy,
        note,
        pathsFlushed: pathsToFlush.length,
        tagsFlushed: ALL_TAGS.length,
        durationMs: Date.now() - startedAt,
        timestamp: FieldValue.serverTimestamp(),
      });
    }

    // ── 5. Broadcast to all connected clients ──────────────────────────────
    await emitToAllClients('system_flush', {
      version: nextVersion,
      triggeredBy,
      note,
      timestamp: Date.now(),
      pathsFlushed: pathsToFlush.length,
    });

    return NextResponse.json({
      success: true,
      version: nextVersion,
      pathsFlushed: pathsToFlush.length,
      tagsFlushed: ALL_TAGS.length,
      durationMs: Date.now() - startedAt,
      results,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: (error as Error)?.message || 'Flush failed' },
      { status: 500 }
    );
  }
}
