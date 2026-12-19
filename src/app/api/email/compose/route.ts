/**
 * Email Compose API — Firebase Firestore-backed personalised send
 *
 * Looks up recipient(s) from Firestore profiles collection, extracts name/email/role,
 * injects it as {{variables}} into the chosen template, then dispatches via Mailgun.
 * Supports:
   • single user by UID
   • multiple UIDs
   • audience segment (all | users | drivers | vendors | agents | handymen | nannies)
   • raw recipient (manual email + name, no UID required)
   • invoice mode (extra structured fields merged into variables)
 *
 * Requires: session cookie or Authorization: Bearer <token>
 */
import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { sendEmail } from '@/lib/mail/mailgun';
import type { EmailSender } from '@/lib/mail/types';
import { requireAdmin } from '@/lib/api-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const AUDIENCE_ROLES: Record<string, string[]> = {
  all:       ['user', 'rider'],
  users:     ['user', 'rider'],
  drivers:   ['driver'],
  vendors:   ['vendor'],
  agents:    ['agent', 'delivery_agent'],
  handymen:  ['handyman'],
  nannies:   ['nanny'],
};

function extractName(p: any): string {
  if (p.full_name)  return p.full_name;
  if (p.first_name || p.last_name) return `${p.first_name || ''} ${p.last_name || ''}`.trim();
  if (p.email) return p.email.split('@')[0];
  return 'Valued Customer';
}

function buildVarsFromProfile(p: any, extra: Record<string, string> = {}): Record<string, string> {
  const name = extractName(p);
  const now  = new Date();
  return {
    name,
    firstName: p.first_name  || name.split(' ')[0] || '',
    lastName:  p.last_name   || name.split(' ').slice(1).join(' ') || '',
    email:     p.email       || '',
    phone:     p.phone       || '',
    role:      p.role        || '',
    city:      p.city        || '',
    year:      String(now.getFullYear()),
    date:      now.toLocaleDateString('en-GB'),
    ...extra,
  };
}

export async function POST(request: NextRequest) {
  const authResult = await requireAdmin(request);
  if ('error' in authResult) return authResult.error;
  const decoded = authResult.decoded;

  try {
    const body = await request.json();
    const {
      uids,           // string[] — specific user UIDs
      audience,       // string   — 'all' | 'users' | 'drivers' | 'vendors' etc.
      rawRecipients,  // { email, name }[] — manual recipients without UID
      templateId,     // Supabase email_templates UUID
      subject,        // override subject
      html,           // raw HTML (if no templateId)
      from,           // EmailSender key or full email
      extraVars,      // Record<string,string>
      invoice,        // { reference, service, amount, items, address, dueDate, notes }
    } = body;

    const db = getAdminFirestore();
    if (!db) {
      return NextResponse.json({ error: 'Firestore not configured' }, { status: 503 });
    }

    let templateHtml    = html || '';
    let templateSubject = subject || '';
    let templateName    = templateId || 'custom';
    let resolvedFrom    = from || 'noreply';

    if (templateId) {
      const snap = await db.collection('email_templates').doc(templateId).get();
      if (!snap.exists) {
        return NextResponse.json({ error: `Template "${templateId}" not found` }, { status: 404 });
      }
      const tpl = snap.data() as { name: string; subject: string; html_content: string; from_sender?: string };
      templateHtml    = tpl.html_content || '';
      templateSubject = subject || tpl.subject || '(No Subject)';
      templateName    = tpl.name || templateId;
      resolvedFrom    = from || tpl.from_sender || 'noreply';
    }

    if (!templateHtml) {
      return NextResponse.json({ error: 'No HTML content. Provide templateId or html.' }, { status: 400 });
    }

    const invoiceVars: Record<string, string> = {};
    if (invoice) {
      const now = new Date();
      invoiceVars.invoiceReference = invoice.reference || `INV-${Date.now().toString(36).toUpperCase()}`;
      invoiceVars.invoiceService   = invoice.service   || '';
      invoiceVars.invoiceAmount    = invoice.amount    || '0';
      invoiceVars.invoiceAddress   = invoice.address   || '';
      invoiceVars.invoiceDueDate   = invoice.dueDate   || '';
      invoiceVars.invoiceNotes     = invoice.notes     || '';
      invoiceVars.invoiceDate      = now.toLocaleDateString('en-GB');
      if (Array.isArray(invoice.items)) {
        invoiceVars.invoiceItems = invoice.items
          .map((it: any) => `${it.description} × ${it.qty} @ ₣${it.unitPrice}`)
          .join(' | ');
      }
    }

    type Recipient = { email: string; vars: Record<string, string> };
    const recipients: Recipient[] = [];

    if (Array.isArray(rawRecipients)) {
      for (const r of rawRecipients) {
        if (!r.email) continue;
        const rName = r.name || 'Customer';
        recipients.push({
          email: r.email,
          vars: {
            name:      rName,
            firstName: rName.split(' ')[0] || rName,
            lastName:  rName.split(' ').slice(1).join(' ') || '',
            email:     r.email,
            year:      String(new Date().getFullYear()),
            date:      new Date().toLocaleDateString('en-GB'),
            ...invoiceVars,
            ...(extraVars || {}),
          },
        });
      }
    }

    if (Array.isArray(uids) && uids.length > 0) {
      for (const uid of uids) {
        const snap = await db.collection('profiles').doc(uid).get();
        if (!snap.exists) continue;
        const p = snap.data();
        if (!p?.email) continue;
        recipients.push({
          email: p.email,
          vars: buildVarsFromProfile(p, { ...invoiceVars, ...(extraVars || {}) }),
        });
      }
    }

    if (audience && AUDIENCE_ROLES[audience]) {
      const roles = AUDIENCE_ROLES[audience];
      for (const role of roles) {
        const snap = await db.collection('profiles').where('role', '==', role).where('status', '==', 'active').limit(500).get();
        for (const doc of snap.docs) {
          const p = doc.data();
          if (!p?.email) continue;
          if (!recipients.find(r => r.email === p.email)) {
            recipients.push({
              email: p.email,
              vars: buildVarsFromProfile(p, { ...invoiceVars, ...(extraVars || {}) }),
            });
          }
        }
      }
    }

    if (recipients.length === 0) {
      return NextResponse.json({ error: 'No valid recipients found.' }, { status: 400 });
    }

    let sent   = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const recipient of recipients) {
      const personalSubject = templateSubject.replace(
        /\{\{(\w+)\}\}/g,
        (_: string, k: string) => recipient.vars[k] || `{{${k}}}`
      );

      const result = await sendEmail({
        to:           recipient.email,
        subject:      personalSubject,
        html:         templateHtml,
        templateName,
        from:         resolvedFrom as EmailSender | string,
        variables:    recipient.vars,
        metadata:     {
          sentBy:         decoded.email,
          audience:       audience || 'targeted',
          recipientCount: recipients.length,
        },
      });

      if (result.success) sent++;
      else {
        failed++;
        errors.push(`${recipient.email}: ${(result as any).error}`);
      }

      if (recipients.length > 1) await new Promise(r => setTimeout(r, 80));
    }

    return NextResponse.json({ success: true, sent, failed, total: recipients.length, errors: errors.length > 0 ? errors : undefined });

  } catch {
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' }, { status: 500 });
  }
}
