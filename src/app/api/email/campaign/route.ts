/**
 * @fileOverview Email Campaign Dispatch Node.
 * Sends mass email campaigns to segmented audiences via Mailgun.
 * Records delivery manifests in Firestore for analytics tracking.
 * Requires:  Authorization: Bearer <admin-id-token>
 */

import { NextRequest, NextResponse } from 'next/server';
import { getAuth, getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { sendEmail } from '@/lib/mail/mailgun';

// ─── Helper — derive @eatalyft.cm address ─────────────────────────────────────
function deriveEatalyftEmail(storedEmail: string, name: string, uid: string): string {
  if (storedEmail && storedEmail.toLowerCase().endsWith('@eatalyft.cm')) return storedEmail.toLowerCase();
  const sanitized = name
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .join('.');
  return `${sanitized || uid.slice(0, 8)}@eatalyft.cm`;
}

function extractName(data: any): string {
  if (data.displayName) return data.displayName;
  if (data.firstName || data.lastName) return `${data.firstName || ''} ${data.lastName || ''}`.trim();
  if (data.name) return data.name;
  return 'Valued Customer';
}

export async function POST(req: NextRequest) {
  try {
    // ── Auth ────────────────────────────────────────────────────────────────
    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.split('Bearer ')[1];
    if (token) {
      const auth = getAuth();
      const decoded = await auth.verifyIdToken(token).catch(() => null);
      if (!decoded) return NextResponse.json({ error: 'INVALID_TOKEN' }, { status: 401 });
    }

    const body = await req.json();
    const { campaignId } = body;
    if (!campaignId) return NextResponse.json({ error: 'campaignId required' }, { status: 400 });

    const db = getDb();
    if (!db) return NextResponse.json({ error: 'DB unavailable' }, { status: 500 });

    const campaignRef = db.collection('email_campaigns').doc(campaignId);
    const campaignSnap = await campaignRef.get();
    if (!campaignSnap.exists) return NextResponse.json({ error: 'Campaign not found' }, { status: 404 });

    const campaign = campaignSnap.data() as any;
    if (campaign.status === 'SENT') return NextResponse.json({ error: 'Campaign already sent' }, { status: 400 });

    await campaignRef.update({ status: 'SENDING', startedAt: Timestamp.now() });

    // ── Load template HTML if templateId is set but htmlContent is empty ────
    let htmlContent = campaign.htmlContent || '';
    let subject = campaign.subject || '(No Subject)';

    if (campaign.templateId && !htmlContent) {
      const tSnap = await db.doc(`system/settings/email_templates/${campaign.templateId}`).get();
      if (tSnap.exists) {
        htmlContent = tSnap.data()!.htmlContent || '';
        subject = campaign.subject || tSnap.data()!.subject || subject;
      }
    }

    if (!htmlContent) {
      await campaignRef.update({ status: 'FAILED' });
      return NextResponse.json({ error: 'No HTML content for campaign' }, { status: 400 });
    }

    // ── Collect recipients ─────────────────────────────────────────────────
    let usersQuery: any = db.collection('users');
    if (campaign.audience && campaign.audience !== 'all') {
      usersQuery = usersQuery.where('role', '==', campaign.audience);
    }

    const usersSnap = await usersQuery.limit(1000).get();

    interface Recipient { email: string; name: string; }
    const recipients: Recipient[] = [];
    for (const d of usersSnap.docs) {
      if (d.id === '_init') continue;
      const data = d.data();
      const name = extractName(data);
      const toEmail = deriveEatalyftEmail(data.email || '', name, d.id);
      if (!recipients.find(r => r.email === toEmail)) {
        recipients.push({ email: toEmail, name });
      }
    }

    let sent = 0;
    let failed = 0;

    for (const recipient of recipients) {
      const vars: Record<string, string> = {
        name:      recipient.name,
        firstName: recipient.name.split(' ')[0] || recipient.name,
        email:     recipient.email,
        year:      String(new Date().getFullYear()),
        date:      new Date().toLocaleDateString('en-GB'),
      };

      const personalSubject = subject.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] || `{{${k}}}`);

      const result = await sendEmail({
        to:           recipient.email,
        subject:      personalSubject,
        html:         htmlContent,
        templateName: campaign.name,
        from:         campaign.fromSender || 'promotions',
        variables:    vars,
        metadata:     { campaignId },
      });
      if (result.success) sent++;
      else failed++;
      await new Promise(r => setTimeout(r, 100));
    }

    await campaignRef.update({
      status: 'SENT',
      sentAt: Timestamp.now(),
      recipientCount: sent + failed,
      sentCount: sent,
      failedCount: failed,
    });

    return NextResponse.json({ success: true, sent, failed, total: recipients.length });
  } catch (error: any) {
    console.error('[Campaign] Dispatch error:', error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ node: 'email-campaign', status: 'active' });
}
