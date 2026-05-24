/**
 * Email Campaign Dispatch — Supabase-backed
 * Sends mass email campaigns to segmented audiences via Mailgun.
 * Reads campaigns from Supabase `email_campaigns` table.
 * Reads templates from Supabase `email_templates` table.
 * Reads recipients from Supabase `profiles` table.
 * Requires: Authorization: Bearer <admin-id-token>
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/mail/mailgun';
import { requireAdmin } from '@/lib/api-auth';
import { logger } from '@/lib/server-logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function extractName(p: any): string {
  if (p.full_name)  return p.full_name;
  if (p.first_name || p.last_name) return `${p.first_name || ''} ${p.last_name || ''}`.trim();
  if (p.name)       return p.name;
  return 'Valued Customer';
}

export async function POST(req: NextRequest) {
  const authResult = await requireAdmin(req);
  if ('error' in authResult) return authResult.error;

  try {
    const body = await req.json();
    const { campaignId } = body;
    if (!campaignId) return NextResponse.json({ error: 'campaignId required' }, { status: 400 });

    const admin = getAdminClient();
    if (!admin) return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });

    // ── Load campaign ────────────────────────────────────────────────────────
    const { data: campaign, error: campErr } = await admin
      .from('email_campaigns')
      .select('*')
      .eq('id', campaignId)
      .single();

    if (campErr || !campaign) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
    }
    if (campaign.status === 'SENT') {
      return NextResponse.json({ error: 'Campaign already sent' }, { status: 400 });
    }

    await admin
      .from('email_campaigns')
      .update({ status: 'SENDING', started_at: new Date().toISOString() })
      .eq('id', campaignId);

    // ── Load template if needed ──────────────────────────────────────────────
    let htmlContent = campaign.html_content || '';
    let subject     = campaign.subject      || '(No Subject)';

    if (campaign.template_id && !htmlContent) {
      const { data: tpl } = await admin
        .from('email_templates')
        .select('html_content, subject')
        .eq('id', campaign.template_id)
        .single();
      if (tpl) {
        htmlContent = tpl.html_content || '';
        subject     = campaign.subject || tpl.subject || subject;
      }
    }

    if (!htmlContent) {
      await admin.from('email_campaigns').update({ status: 'FAILED' }).eq('id', campaignId);
      return NextResponse.json({ error: 'No HTML content for campaign' }, { status: 400 });
    }

    // ── Collect recipients from Supabase profiles ────────────────────────────
    let profilesQuery = admin
      .from('profiles')
      .select('id, full_name, first_name, last_name, email, role')
      .eq('status', 'active')
      .not('email', 'is', null)
      .limit(1000);

    if (campaign.audience && campaign.audience !== 'all') {
      profilesQuery = profilesQuery.eq('role', campaign.audience);
    }

    const { data: profiles } = await profilesQuery;

    const recipients: { email: string; name: string }[] = [];
    const seen = new Set<string>();
    for (const p of profiles || []) {
      if (!p.email || seen.has(p.email)) continue;
      seen.add(p.email);
      recipients.push({ email: p.email, name: extractName(p) });
    }

    // ── Send loop ────────────────────────────────────────────────────────────
    let sent   = 0;
    let failed = 0;

    for (const recipient of recipients) {
      const vars: Record<string, string> = {
        name:      recipient.name,
        firstName: recipient.name.split(' ')[0] || recipient.name,
        lastName:  recipient.name.split(' ').slice(1).join(' ') || '',
        email:     recipient.email,
        year:      String(new Date().getFullYear()),
        date:      new Date().toLocaleDateString('en-GB'),
      };

      const personalSubject = subject.replace(
        /\{\{(\w+)\}\}/g,
        (_: string, k: string) => vars[k] || `{{${k}}}`
      );

      const result = await sendEmail({
        to:           recipient.email,
        subject:      personalSubject,
        html:         htmlContent,
        templateName: campaign.name || campaignId,
        from:         campaign.from_sender || 'promotions',
        variables:    vars,
        metadata:     { campaignId },
      });

      if (result.success) sent++;
      else failed++;
      await new Promise(r => setTimeout(r, 100));
    }

    await admin.from('email_campaigns').update({
      status:          'SENT',
      sent_at:         new Date().toISOString(),
      recipient_count: sent + failed,
      sent_count:      sent,
      failed_count:    failed,
    }).eq('id', campaignId);

    return NextResponse.json({ success: true, sent, failed, total: recipients.length });

  } catch (err: any) {
    logger.error('[Campaign] dispatch failed', { route: '/api/email/campaign', extra: { error: err.message } });
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ node: 'email-campaign', status: 'active' });
}
