/**
 * Email Compose API — Firestore-aware personalised send
 *
 * Looks up recipient(s) from Firestore, extracts name/email/role data,
 * injects it as {{variables}} into the chosen template, then dispatches
 * via Mailgun.  Supports:
 *   • single user by UID
 *   • multiple UIDs
 *   • audience segment (all | users | drivers | vendors | agents | handymen | nannies)
 *   • raw recipient (manual email + name, no UID required)
 *   • invoice mode (extra structured fields merged into variables)
 *
 * Requires:  Authorization: Bearer <admin-id-token>
 */
import { NextRequest, NextResponse } from 'next/server';
import { getAuth, getDb } from '@/ai/firebase';
import { sendEmail } from '@/lib/mail/mailgun';
import { type EmailSender } from '@/lib/mail/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// ─── Audience → Firestore collection mapping ──────────────────────────────────
const AUDIENCE_COLLECTIONS: Record<string, string[]> = {
  all:       ['users'],
  users:     ['users'],
  drivers:   ['drivers'],
  vendors:   ['vendors'],
  agents:    ['agents'],
  handymen:  ['handymen'],
  nannies:   ['nannies'],
};

// ─── Extract a display name from any user/partner doc ─────────────────────────
function extractName(doc: any): string {
  if (doc.displayName) return doc.displayName;
  if (doc.firstName || doc.lastName) return `${doc.firstName || ''} ${doc.lastName || ''}`.trim();
  if (doc.name) return doc.name;
  return 'Valued Customer';
}

/**
 * Derives an @eatalyft.cm email from stored data.
 * If the stored email already ends @eatalyft.cm, use it directly.
 */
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

// ─── Build the base variable map from a user document ────────────────────────
function buildVarsFromUser(data: any, uid: string, extra: Record<string, string> = {}): Record<string, string> {
  const name = extractName(data);
  const derivedEmail = deriveEatalyftEmail(data.email || '', name, uid);
  const now = new Date();
  return {
    name,
    firstName:   data.firstName   || name.split(' ')[0] || '',
    lastName:    data.lastName    || name.split(' ').slice(1).join(' ') || '',
    email:       derivedEmail,
    phone:       data.phoneNumber || '',
    role:        data.role        || '',
    city:        data.city        || data.location?.city || '',
    year:        String(now.getFullYear()),
    date:        now.toLocaleDateString('en-GB'),
    ...extra,
  };
}

export async function POST(request: NextRequest) {
  try {
    // ── Auth ────────────────────────────────────────────────────────────────
    const token = request.headers.get('Authorization')?.split('Bearer ')[1];
    if (!token) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

    const auth = getAuth();
    const decoded = await auth.verifyIdToken(token).catch(() => null);
    if (!decoded) return NextResponse.json({ error: 'INVALID_TOKEN' }, { status: 401 });

    // ── Body ────────────────────────────────────────────────────────────────
    const body = await request.json();
    const {
      // recipient targeting
      uids,           // string[] — specific user UIDs
      audience,       // string   — 'all' | 'users' | 'drivers' | 'vendors' etc.
      rawRecipients,  // { email, name }[] — manual recipients without UID
      // content
      templateId,     // Firestore template doc ID
      subject,        // override subject
      html,           // raw HTML (if no templateId)
      from,           // EmailSender key or full email
      // extra variables merged into each send
      extraVars,      // Record<string,string>
      // invoice fields (merged into vars automatically)
      invoice,        // { reference, service, amount, items, address, dueDate, notes }
    } = body;

    const db = getDb();

    // ── Load template ───────────────────────────────────────────────────────
    let templateHtml = html || '';
    let templateSubject = subject || '';
    let templateName = templateId || 'custom';

    if (templateId) {
      const tSnap = await db.doc(`system/settings/email_templates/${templateId}`).get();
      if (!tSnap.exists) return NextResponse.json({ error: `Template "${templateId}" not found` }, { status: 404 });
      const t = tSnap.data()!;
      templateHtml    = t.htmlContent || '';
      templateSubject = subject || t.subject || '(No Subject)';
      templateName    = t.name || templateId;
      // Use template's preferred sender if not overridden
      body.from = from || t.fromSender || 'noreply';
    }

    if (!templateHtml) return NextResponse.json({ error: 'No HTML content. Provide templateId or html.' }, { status: 400 });

    // ── Build invoice variable fragment ─────────────────────────────────────
    const invoiceVars: Record<string, string> = {};
    if (invoice) {
      const now = new Date();
      invoiceVars.invoiceReference  = invoice.reference  || `INV-${Date.now().toString(36).toUpperCase()}`;
      invoiceVars.invoiceService    = invoice.service    || '';
      invoiceVars.invoiceAmount     = invoice.amount     || '0';
      invoiceVars.invoiceAddress    = invoice.address    || '';
      invoiceVars.invoiceDueDate    = invoice.dueDate    || '';
      invoiceVars.invoiceNotes      = invoice.notes      || '';
      invoiceVars.invoiceDate       = now.toLocaleDateString('en-GB');
      // items = array of { description, qty, unitPrice }
      if (invoice.items && Array.isArray(invoice.items)) {
        invoiceVars.invoiceItems = invoice.items
          .map((item: any) => `${item.description} × ${item.qty} @ ₣${item.unitPrice}`)
          .join(' | ');
      }
    }

    // ── Collect recipients ───────────────────────────────────────────────────
    type Recipient = { email: string; vars: Record<string, string> };
    const recipients: Recipient[] = [];

    // 1) Raw / manually specified recipients (includes derived @eatalyft.cm addresses from search mode)
    if (rawRecipients && Array.isArray(rawRecipients)) {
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

    // 2) Specific UIDs
    if (uids && Array.isArray(uids) && uids.length > 0) {
      const chunks: string[][] = [];
      for (let i = 0; i < uids.length; i += 10) chunks.push(uids.slice(i, i + 10));
      for (const chunk of chunks) {
        const snaps = await Promise.all(chunk.map(uid => db.doc(`users/${uid}`).get()));
        for (const snap of snaps) {
          if (!snap.exists) continue;
          const data = snap.data()!;
          const uid = snap.id;
          const name = extractName(data);
          const toEmail = deriveEatalyftEmail(data.email || '', name, uid);
          recipients.push({ email: toEmail, vars: buildVarsFromUser(data, uid, { ...invoiceVars, ...(extraVars || {}) }) });
        }
      }
    }

    // 3) Audience segment
    if (audience && AUDIENCE_COLLECTIONS[audience]) {
      const colls = AUDIENCE_COLLECTIONS[audience];
      for (const coll of colls) {
        let q: any = db.collection(coll).limit(500);
        // For 'users' audience, filter to role === 'user' to exclude drivers etc.
        if (audience === 'users') q = q.where('role', '==', 'user');
        const snap = await q.get();
        for (const d of snap.docs) {
          const data = d.data();
          const uid = d.id;
          const name = extractName(data);
          const toEmail = deriveEatalyftEmail(data.email || '', name, uid);
          // De-duplicate by derived email
          if (!recipients.find(r => r.email === toEmail)) {
            recipients.push({ email: toEmail, vars: buildVarsFromUser(data, uid, { ...invoiceVars, ...(extraVars || {}) }) });
          }
        }
      }
    }

    if (recipients.length === 0) {
      return NextResponse.json({ error: 'No valid recipients found.' }, { status: 400 });
    }

    // ── Send loop ────────────────────────────────────────────────────────────
    let sent = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const recipient of recipients) {
      // Personalise subject (replace {{name}} etc.)
      const personalSubject = templateSubject.replace(/\{\{(\w+)\}\}/g, (_, k) => recipient.vars[k] || `{{${k}}}`);

      const result = await sendEmail({
        to:           recipient.email,
        subject:      personalSubject,
        html:         templateHtml,
        templateName: templateName,
        from:         (body.from || 'noreply') as EmailSender | string,
        variables:    recipient.vars,
        metadata:     { sentBy: decoded.email, audience: audience || 'targeted', recipientCount: recipients.length },
      });

      if (result.success) sent++;
      else { failed++; errors.push(`${recipient.email}: ${result.error}`); }

      // Small delay between sends to respect rate limits
      if (recipients.length > 1) await new Promise(r => setTimeout(r, 80));
    }

    return NextResponse.json({
      success: true,
      sent,
      failed,
      total: recipients.length,
      errors: errors.length > 0 ? errors : undefined,
    });

  } catch (error: any) {
    console.error('[Compose API]', error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
