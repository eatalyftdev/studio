/**
 * /api/admin/email-templates
 * GET    — list all email templates from Supabase
 * POST   — create a new template
 * PUT    — update an existing template (body: { id, ...fields })
 * DELETE — delete a template (?id=UUID)
 */
import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { withAdminAuth } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function listTemplates(_req: NextRequest) {
  const admin = getAdminClient();
  if (!admin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });

  const { data, error } = await admin
    .from('email_templates')
    .select('id, name, subject, category, from_sender, html_content, variables, is_active, created_at, updated_at')
    .order('updated_at', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const templates = (data || []).map(t => ({
    id:          t.id,
    name:        t.name,
    subject:     t.subject,
    category:    t.category,
    fromSender:  t.from_sender,
    htmlContent: t.html_content,
    variables:   t.variables || [],
    isActive:    t.is_active,
    updatedAt:   t.updated_at,
  }));

  return NextResponse.json({ templates });
}

async function createTemplate(req: NextRequest) {
  const admin = getAdminClient();
  if (!admin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });

  const body = await req.json();
  const { name, subject, category, fromSender, htmlContent, variables } = body;

  if (!name || !htmlContent) {
    return NextResponse.json({ error: 'name and htmlContent are required' }, { status: 400 });
  }

  const { data, error } = await admin
    .from('email_templates')
    .insert({
      name,
      subject:      subject     || '',
      category:     category    || 'general',
      from_sender:  fromSender  || 'noreply',
      html_content: htmlContent,
      variables:    variables   || [],
      updated_at:   new Date().toISOString(),
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ template: data }, { status: 201 });
}

async function updateTemplate(req: NextRequest) {
  const admin = getAdminClient();
  if (!admin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });

  const body = await req.json();
  const { id, ...fields } = body;

  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  const update: Record<string, any> = { updated_at: new Date().toISOString() };
  if (fields.name        !== undefined) update.name        = fields.name;
  if (fields.subject     !== undefined) update.subject     = fields.subject;
  if (fields.category    !== undefined) update.category    = fields.category;
  if (fields.fromSender  !== undefined) update.from_sender = fields.fromSender;
  if (fields.htmlContent !== undefined) update.html_content = fields.htmlContent;
  if (fields.variables   !== undefined) update.variables   = fields.variables;
  if (fields.isActive    !== undefined) update.is_active   = fields.isActive;

  const { data, error } = await admin
    .from('email_templates')
    .update(update)
    .eq('id', id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ template: data });
}

async function deleteTemplate(req: NextRequest) {
  const admin = getAdminClient();
  if (!admin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });

  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id query param required' }, { status: 400 });

  const { error } = await admin.from('email_templates').delete().eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

export const GET = withAdminAuth(listTemplates);
export const POST = withAdminAuth(createTemplate);
export const PUT = withAdminAuth(updateTemplate);
export const DELETE = withAdminAuth(deleteTemplate);
