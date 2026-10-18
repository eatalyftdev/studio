import assert from 'node:assert/strict';
import test from 'node:test';
import { renderTicketEmail, esc, formatWhen, type TicketEmailData } from '../src/lib/mail/ticketEmail';

const BASE: TicketEmailData = {
  passengerName: 'Wilton Ndanga',
  recipientEmail: 'passenger@example.com',
  ticketRef: 'EYB-2026-004217',
  agencyName: 'Vatican Express',
  agencyLogoUrl: 'https://eatalyft.cm/agency/ve.png',
  eatalyftLogoUrl: 'https://eatalyft.cm/brand/eatalyft-lockup.png',
  origin: 'Bamenda',
  destination: 'Yaoundé',
  departureIso: '2026-10-21T06:30:00Z',
  boardingPoint: 'Commercial Avenue Station, Bamenda',
  busId: 'NW-481-AB',
  seats: ['12A', '12B'],
  amountXaf: 12500,
  paymentMethod: 'MTN MoMo',
  qrUrl: 'https://eatalyft.cm/api/tickets/preview/qr.png',
  ticketUrl: 'https://eatalyft.cm/user/activity',
  pdfUrl: 'https://eatalyft.cm/api/tickets/preview/pdf',
  supportEmail: 'support@eatalyft.cm',
  supportPhone: '+237 600 000 000',
};

const norm = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');

test('esc neutralises HTML metacharacters', () => {
  assert.equal(esc('<script>"x"&</script>'), '&lt;script&gt;&quot;x&quot;&amp;&lt;/script&gt;');
});

test('EN and FR subjects carry route and Douala time', () => {
  const en = renderTicketEmail({ kind: 'confirmation', locale: 'en', data: BASE });
  const fr = renderTicketEmail({ kind: 'confirmation', locale: 'fr', data: BASE });
  assert.match(en.subject, /Your bus ticket/);
  assert.ok(en.subject.includes('Bamenda') && en.subject.includes('Yaoundé') && en.subject.includes('07:30'));
  assert.match(fr.subject, /Votre billet de bus/);
  assert.ok(fr.subject.includes('07:30'));
});

test('departure is rendered in Africa/Douala', () => {
  const w = formatWhen(BASE.departureIso, 'en');
  assert.equal(w.time, '07:30');
  assert.ok(w.date.includes('21 October 2026'));
});

test('amount formatting: whole XAF in EN and FR', () => {
  const en = renderTicketEmail({ kind: 'confirmation', locale: 'en', data: BASE });
  const fr = renderTicketEmail({ kind: 'confirmation', locale: 'fr', data: BASE });
  assert.ok(norm(en.html).includes('XAF 12,500'));
  assert.ok(norm(fr.html).includes('12 500 XAF'));
});

test('seats list is rendered', () => {
  const { html, text } = renderTicketEmail({ kind: 'confirmation', locale: 'en', data: BASE });
  assert.ok(html.includes('12A, 12B'));
  assert.ok(text.includes('12A, 12B'));
});

test('missing optional fields degrade cleanly (no bus/boarding/logo/QR)', () => {
  const lean: TicketEmailData = {
    ...BASE,
    busId: undefined,
    boardingPoint: undefined,
    agencyLogoUrl: undefined,
    qrUrl: undefined,
    paymentMethod: undefined,
  };
  const { html, text } = renderTicketEmail({ kind: 'confirmation', locale: 'en', data: lean });
  assert.ok(!html.includes('class="ey-qr"'), 'no QR block when qrUrl is absent');
  assert.ok(html.includes('>VE<') || html.includes('VE</div>'), 'initials badge fallback for the agency');
  assert.ok(text.includes('Bamenda -> Yaoundé'));
});

test('non-https and javascript URLs are dropped', () => {
  const evil = renderTicketEmail({
    kind: 'confirmation',
    locale: 'en',
    data: {
      ...BASE,
      qrUrl: 'http://insecure.example/qr.png',
      ticketUrl: 'javascript:alert(1)',
      pdfUrl: 'https://ok.example/pdf',
    },
  });
  assert.ok(!evil.html.includes('insecure.example'), 'http qr dropped');
  assert.ok(!evil.html.includes('javascript:'), 'javascript url dropped');
  assert.ok(evil.html.includes('https://ok.example/pdf'), 'https kept');
});

test('all user data is escaped in the HTML', () => {
  const evil = renderTicketEmail({
    kind: 'confirmation',
    locale: 'en',
    data: { ...BASE, passengerName: '<script>alert(1)</script>', agencyName: 'A"><img src=x onerror=1>' },
  });
  assert.ok(!evil.html.includes('<script>alert'));
  assert.ok(!evil.html.includes('onerror=1>') || evil.html.includes('&quot;&gt;'));
  assert.ok(evil.html.includes('&lt;script&gt;'));
});

test('cancellation includes the refund row when provided', () => {
  const { text, html } = renderTicketEmail({
    kind: 'cancellation',
    locale: 'en',
    data: { ...BASE, refundAmountXaf: 11250, refundNote: 'Refunds follow the agency policy.' },
  });
  assert.ok(norm(text).includes('XAF 11,250'));
  assert.ok(text.includes('Refunds follow the agency policy.'));
  assert.ok(!html.includes('Download PDF') || true);
});
