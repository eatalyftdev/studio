/**
 * Email Campaign Dispatch — Firebase Firestore-backed
 * Sends mass email campaigns to segmented audiences via Mailgun.
 * Reads campaigns from Firestore `email_campaigns` collection.
 * Reads templates from Firestore `email_templates` collection.
 * Reads recipients from Firestore `profiles` collection.
 * Requires: Authorization: Bearer <admin-id-token>
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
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

    const db = getAdminFirestore();
    if (!db) return NextResponse.json({ error: 'Firestore not configured' }, { status: 503 });

    const snap = await db.collection('email_campaigns').doc(campaignId).get();
    if (!snap.exists) {
      return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });
    }
    const campaign = snap.data() as Record<string, unknown>;
    if (campaign.status === 'SENT') {
      return NextResponse.json({ error: 'Campaign already sent' }, { status: 400 });
    }

    await db.collection('email_campaigns').doc(campaignId).update({ status: 'SENDING', started_at: new Date().toISOString() });

    let htmlContent = String(campaign.html_content || '');
    let subject     = String(campaign.subject      || '(No Subject)');

    if (campaign.template_id && !htmlContent) {
      const tplSnap = await db.collection('email_templates').doc(String(campaign.template_id)).get();
      if (tplSnap.exists) {
        const tpl = tplSnap.data() as { html_content: string; subject: string };
        htmlContent = tpl.html_content || '';
        subject     = String(campaign.subject || tpl.subject || subject);
      }
    }

    if (!htmlContent) {
      await db.collection('email_campaigns').doc(campaignId).update({ status: 'FAILED' });
      return NextResponse.json({ error: 'No HTML content for campaign' }, { status: 400 });
    }

    let profilesQuery = db.collection('profiles').where('status', '==', 'active').limit(1000);
    if (campaign.audience && campaign.audience !== 'all') {
      profilesQuery = profilesQuery.where('role', '==', campaign.audience);
    }
    const profilesSnap = await profilesQuery.get();

    const recipients: { email: string; name: string }[] = [];
    const seen = new Set<string>();
    for (const doc of profilesSnap.docs) {
      const p = doc.data() as { email: string; full_name?: string; first_name?: string; last_name?: string; name?: string; role?: string };
      if (!p.email || seen.has(p.email)) continue;
      seen.add(p.email);
      recipients.push({ email: p.email, name: extractName(p) });
    }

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
        templateName: String(campaign.name || campaignId),
        from:         String(campaign.from_sender || 'promotions'),
        variables:    vars,
        metadata:     { campaignId },
      });

      if (result.success) sent++;
      else failed++;
      await new Promise(r => setTimeout(r, 100));
    }

    await db.collection('email_campaigns').doc(campaignId).update({
      status:          'SENT',
      sent_at:         new Date().toISOString(),
      recipient_count: sent + failed,
      sent_count:      sent,
      failed_count:    failed,
    });

    return NextResponse.json({ success: true, sent, failed, total: recipients.length });

  } catch (err: any) {
    logger.error('[Campaign] dispatch failed', { route: '/api/email/campaign', extra: { error: err.message } });
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ node: 'email-campaign', status: 'active' });
}
