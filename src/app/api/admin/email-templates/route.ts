/**
 * /api/admin/email-templates
 * GET    — list all email templates from Firestore
 * POST   — create a new template
 * PUT    — update an existing template (body: { id, ...fields })
 * DELETE — delete a template (?id=UUID)
 */
import { NextRequest, NextResponse } from 'next/server';
import { withAdminAuth } from '@/lib/api-auth';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { writeAdminAuditLog } from '@/lib/admin/audit-log';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function listTemplates(_req: NextRequest) {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'Firestore not configured' }, { status: 503 });

  const snap = await db.collection('email_templates').orderBy('updated_at', 'desc').get();
  const templates = snap.docs.map((t) => {
    const d = t.data();
    return {
      id: t.id,
      name: d.name,
      subject: d.subject,
      category: d.category,
      fromSender: d.from_sender,
      htmlContent: d.html_content,
      variables: d.variables || [],
      isActive: d.is_active,
      updatedAt: d.updated_at,
    };
  });

  return NextResponse.json({ templates });
}

async function createTemplate(req: NextRequest) {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'Firestore not configured' }, { status: 503 });

  const body = await req.json();
  const { name, subject, category, fromSender, htmlContent, variables } = body;

  if (!name || !htmlContent) {
    return NextResponse.json({ error: 'name and htmlContent are required' }, { status: 400 });
  }

  const docRef = db.collection('email_templates').doc();
  await docRef.set({
    name,
    subject: subject || '',
    category: category || 'general',
    from_sender: fromSender || 'noreply',
    html_content: htmlContent,
    variables: variables || [],
    updated_at: new Date().toISOString(),
  });

  return NextResponse.json({ template: { id: docRef.id, name, subject, category, fromSender, htmlContent, variables } }, { status: 201 });
}

async function updateTemplate(req: NextRequest) {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'Firestore not configured' }, { status: 503 });

  const body = await req.json();
  const { id, ...fields } = body;

  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const update: Record<string, any> = { updated_at: new Date().toISOString() };
  if (fields.name !== undefined) update.name = fields.name;
  if (fields.subject !== undefined) update.subject = fields.subject;
  if (fields.category !== undefined) update.category = fields.category;
  if (fields.fromSender !== undefined) update.from_sender = fields.fromSender;
  if (fields.htmlContent !== undefined) update.html_content = fields.htmlContent;
  if (fields.variables !== undefined) update.variables = fields.variables;
  if (fields.isActive !== undefined) update.is_active = fields.isActive;

  await db.collection('email_templates').doc(id).update(update);
  return NextResponse.json({ template: { id, ...fields } });
}

async function deleteTemplate(req: NextRequest) {
  const db = getAdminFirestore();
  if (!db) return NextResponse.json({ error: 'Firestore not configured' }, { status: 503 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id query param required' }, { status: 400 });

  await db.collection('email_templates').doc(id).delete();
  return NextResponse.json({ ok: true });
}

export const GET = withAdminAuth(listTemplates);
export const POST = withAdminAuth(createTemplate);
export const PUT = withAdminAuth(updateTemplate);
export const DELETE = withAdminAuth(deleteTemplate);
