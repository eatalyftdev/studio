/**
 * @fileOverview Email Campaign Dispatch Node.
 * Sends mass email campaigns to segmented audiences via Mailgun.
 * Records delivery manifests in Firestore for analytics tracking.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { sendEmail } from '@/lib/mail/mailgun';

export async function POST(req: NextRequest) {
  try {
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

    let usersQuery = db.collection('users');
    let filteredQuery: any = usersQuery;

    if (campaign.audience !== 'all') {
      filteredQuery = usersQuery.where('role', '==', campaign.audience);
    }

    const usersSnap = await filteredQuery.limit(1000).get();
    const recipients: string[] = usersSnap.docs
      .map((d: any) => d.data()?.email)
      .filter(Boolean);

    let sent = 0;
    let failed = 0;

    for (const email of recipients) {
      const result = await sendEmail({
        to: email,
        subject: campaign.subject,
        html: campaign.htmlContent,
        templateName: campaign.name,
        metadata: { campaignId },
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
