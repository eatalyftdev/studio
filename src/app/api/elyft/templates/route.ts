/**
 * GET  /api/elyft/templates          — list templates (admin: all; others: own role)
 * POST /api/elyft/templates          — create template (admin only)
 * PUT  /api/elyft/templates          — update template (admin only) body: { id, ...fields }
 * DELETE /api/elyft/templates?id=    — delete template (admin only)
 */

import { NextRequest, NextResponse } from 'next/server';
import { withAuth } from '@/lib/api-auth';
import { getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';
import { Timestamp } from 'firebase-admin/firestore';
import { v4 as uuid } from 'uuid';
import type { AITemplateInput } from '@/types/elyft-ai';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isAdmin(role: string) {
  return ['admin', 'superAdmin', 'super_admin'].includes(role);
}

export const GET = withAuth(async (request: NextRequest, decoded) => {
  if (!isAdminConfigured()) return NextResponse.json({ ok: true, templates: [] });

  const { searchParams } = request.nextUrl;
  const role = searchParams.get('role') ?? decoded.role;

  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ ok: true, templates: [] });
    let q = isAdmin(decoded.role)
      ? db.collection('ai_templates').orderBy('updatedAt', 'desc').limit(200)
      : db.collection('ai_templates').where('role', '==', role).where('isActive', '==', true).limit(50);

    const snap = await q.get();
    const templates = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ ok: true, templates });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
});

export const POST = withAuth(async (request: NextRequest, decoded) => {
  if (!isAdmin(decoded.role)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (!isAdminConfigured()) return NextResponse.json({ error: 'firebase_not_configured' }, { status: 503 });

  let body: AITemplateInput;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }

  const { name, role, systemPrompt, metaTitle, metaDescription, metaKeywords, ogImage, isActive } = body;
  if (!name || !role || !systemPrompt) {
    return NextResponse.json({ error: 'name, role and systemPrompt are required' }, { status: 400 });
  }
  if (metaTitle && metaTitle.length > 60) return NextResponse.json({ error: 'metaTitle max 60 chars' }, { status: 400 });
  if (metaDescription && metaDescription.length > 160) return NextResponse.json({ error: 'metaDescription max 160 chars' }, { status: 400 });

  const id = uuid();
  const now = Timestamp.now();
  const doc = { id, name, role, systemPrompt, metaTitle: metaTitle ?? '', metaDescription: metaDescription ?? '', metaKeywords: metaKeywords ?? '', ogImage: ogImage ?? '', isActive: isActive ?? true, createdAt: now, updatedAt: now };

  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'Firestore not initialized' }, { status: 503 });
    await db.collection('ai_templates').doc(id).set(doc);
    return NextResponse.json({ ok: true, template: doc }, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
});

export const PUT = withAuth(async (request: NextRequest, decoded) => {
  if (!isAdmin(decoded.role)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (!isAdminConfigured()) return NextResponse.json({ error: 'firebase_not_configured' }, { status: 503 });

  let body: Partial<AITemplateInput> & { id: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }

  const { id, ...updates } = body;
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  if (updates.metaTitle && updates.metaTitle.length > 60) return NextResponse.json({ error: 'metaTitle max 60 chars' }, { status: 400 });
  if (updates.metaDescription && updates.metaDescription.length > 160) return NextResponse.json({ error: 'metaDescription max 160 chars' }, { status: 400 });

  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'Firestore not initialized' }, { status: 503 });
    await db.collection('ai_templates').doc(id).update({ ...updates, updatedAt: Timestamp.now() });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
});

export const DELETE = withAuth(async (request: NextRequest, decoded) => {
  if (!isAdmin(decoded.role)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  if (!isAdminConfigured()) return NextResponse.json({ error: 'firebase_not_configured' }, { status: 503 });

  const id = request.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

  try {
    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'Firestore not initialized' }, { status: 503 });
    await db.collection('ai_templates').doc(id).delete();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
});
