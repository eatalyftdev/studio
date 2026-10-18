export type Locale = 'en' | 'fr';
export type Kind = 'confirmation' | 'reminder' | 'cancellation';

export interface TicketEmailData {
  passengerName: string;
  recipientEmail: string;
  ticketRef: string;
  agencyName: string;
  agencyLogoUrl?: string;         // https PNG/JPEG; falls back to an initials badge
  eatalyftLogoUrl: string;        // https PNG of the Eatalyft lockup (white background version)
  origin: string;
  destination: string;
  departureIso: string;           // ISO 8601, rendered in Africa/Douala
  boardingPoint?: string;         // station / address
  busId?: string;                 // bus ID or plate
  seats: string[];                // e.g. ["12A","12B"]
  amountXaf: number;              // whole XAF
  paymentMethod?: string;         // e.g. "MTN MoMo"
  qrUrl?: string;                 // https PNG
  ticketUrl: string;              // https link to the ticket page
  pdfUrl?: string;                // https link to the PDF e-ticket
  supportEmail: string;
  supportPhone?: string;
  arrivalMinutes?: number;        // configurable per agency; default 30
  refundAmountXaf?: number;       // cancellation only
  refundNote?: string;            // cancellation only (policy text from the agency)
}

const RED = '#DC2626', RED_TEXT = '#C81E1E', INK = '#0A0A0A', MUTED = '#4B5563', LINE = '#E5E7EB', BG = '#F3F4F6';

const T = {
  en: {
    lang: 'en',
    subject: {
      confirmation: (d: string, o: string, t: string) => `🎫 Your bus ticket: ${o} → ${t} (${d})`,
      reminder: (d: string, o: string, t: string) => `⏰ Reminder: your bus leaves ${d}, ${o} → ${t}`,
      cancellation: (d: string, o: string, t: string) => `Ticket cancelled: ${o} → ${t} (${d})`,
    },
    preheader: {
      confirmation: 'Your seat is confirmed. Show the QR code when you board.',
      reminder: 'Your trip is coming up. Here are your boarding details.',
      cancellation: 'Your ticket has been cancelled. Details below.',
    },
    title: { confirmation: 'Ticket confirmed', reminder: 'Your trip is coming up', cancellation: 'Ticket cancelled' },
    intro: {
      confirmation: (n: string) => `Hi ${n}, your seat is booked and paid. Keep this email: your QR code is your boarding pass.`,
      reminder: (n: string) => `Hi ${n}, this is a friendly reminder about your upcoming trip. Please check your boarding details below.`,
      cancellation: (n: string) => `Hi ${n}, your ticket has been cancelled. The details are below.`,
    },
    labels: { passenger: 'Passenger', ticket: 'Ticket reference', seats: 'Seat(s)', bus: 'Bus', boarding: 'Boarding point', payment: 'Payment', amount: 'Amount paid', departure: 'Departure', refund: 'Refund' },
    viewTicket: 'View ticket', downloadPdf: 'Download PDF',
    note: (m: number) => `Please arrive at least ${m} minutes before departure and keep a valid ID with you. Show the QR code to the agent when boarding.`,
    noteCancel: 'If you did not request this cancellation, contact us right away.',
    help: 'Need help?', sentTo: (e: string) => `This message was sent to ${e} because of a booking on Eatalyft.`,
    qrAlt: (r: string) => `Ticket QR code, reference ${r}`, logoAlt: (n: string) => `${n} logo`,
    footer: 'Eatalyft Bus System. Travel. Order. Pay. Live better.',
    dir: 'ltr',
  },
  fr: {
    lang: 'fr',
    subject: {
      confirmation: (d: string, o: string, t: string) => `🎫 Votre billet de bus : ${o} → ${t} (${d})`,
      reminder: (d: string, o: string, t: string) => `⏰ Rappel : votre bus part ${d}, ${o} → ${t}`,
      cancellation: (d: string, o: string, t: string) => `Billet annulé : ${o} → ${t} (${d})`,
    },
    preheader: {
      confirmation: 'Votre place est confirmée. Présentez le code QR à l’embarquement.',
      reminder: 'Votre voyage approche. Voici les détails d’embarquement.',
      cancellation: 'Votre billet a été annulé. Détails ci-dessous.',
    },
    title: { confirmation: 'Billet confirmé', reminder: 'Votre voyage approche', cancellation: 'Billet annulé' },
    intro: {
      confirmation: (n: string) => `Bonjour ${n}, votre place est réservée et payée. Conservez cet e-mail : votre code QR est votre titre d’embarquement.`,
      reminder: (n: string) => `Bonjour ${n}, petit rappel concernant votre voyage à venir. Vérifiez vos informations d’embarquement ci-dessous.`,
      cancellation: (n: string) => `Bonjour ${n}, votre billet a été annulé. Les détails sont ci-dessous.`,
    },
    labels: { passenger: 'Passager', ticket: 'Référence du billet', seats: 'Place(s)', bus: 'Bus', boarding: 'Point d’embarquement', payment: 'Paiement', amount: 'Montant payé', departure: 'Départ', refund: 'Remboursement' },
    viewTicket: 'Voir le billet', downloadPdf: 'Télécharger le PDF',
    note: (m: number) => `Merci d’arriver au moins ${m} minutes avant le départ et de vous munir d’une pièce d’identité valide. Présentez le code QR à l’agent lors de l’embarquement.`,
    noteCancel: 'Si vous n’êtes pas à l’origine de cette annulation, contactez-nous immédiatement.',
    help: 'Besoin d’aide ?', sentTo: (e: string) => `Ce message a été envoyé à ${e} suite à une réservation sur Eatalyft.`,
    qrAlt: (r: string) => `Code QR du billet, référence ${r}`, logoAlt: (n: string) => `Logo ${n}`,
    footer: 'Eatalyft Bus System. Voyagez. Commandez. Payez. Vivez mieux.',
    dir: 'ltr',
  },
} as const;

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}
function safeUrl(u: string | undefined): string | undefined {
  if (!u) return undefined;
  try { const x = new URL(u); return x.protocol === 'https:' ? x.toString() : undefined; } catch { return undefined; }
}
export function formatXaf(n: number, locale: Locale): string {
  const v = Math.round(n);
  return new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { maximumFractionDigits: 0 }).format(v).replace(/[\u202f\u00a0]/g, locale === 'fr' ? '\u00a0' : ',') .replace(/^(-?)(.*)$/, locale === 'fr' ? '$1$2\u00a0XAF' : '$1XAF\u00a0$2').replace(/,(?=\d{3}(\D|$))/g, ',');
}
export function formatWhen(iso: string, locale: Locale) {
  const d = new Date(iso);
  const tz = 'Africa/Douala';
  const loc = locale === 'fr' ? 'fr-FR' : 'en-GB';
  const date = new Intl.DateTimeFormat(loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz }).format(d);
  const short = new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', timeZone: tz }).format(d);
  const time = new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: tz }).format(d);
  return { date, short, time };
}
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || 'E';

function row(label: string, value: string) {
  return `<tr><td class="ey-muted" style="padding:6px 0;font:400 13px/1.4 Poppins,Arial,Helvetica,sans-serif;color:${MUTED};width:42%;vertical-align:top">${esc(label)}</td><td class="ey-text" style="padding:6px 0;font:600 14px/1.4 Poppins,Arial,Helvetica,sans-serif;color:${INK};vertical-align:top">${esc(value)}</td></tr>`;
}

/**
 * Eatalyft bus-ticket emails (English + French): confirmation, reminder,
 * cancellation. Pure: renderTicketEmail({ kind, locale, data }) ->
 * { subject, html, text }.
 * - Table-based, inline-styled, 600px, mobile stacking, dark-mode friendly
 *   (prefers-color-scheme).
 * - Every variable is HTML-escaped; URLs must be https (validated, else dropped).
 * - No data URIs (Gmail blocks them): host the QR as a PNG https URL
 *   (e.g. /api/tickets/:id/qr.png?t=<signed token>).
 */
export function renderTicketEmail({ kind, locale, data }: { kind: Kind; locale: Locale; data: TicketEmailData }) {
  const L = T[locale];
  const w = formatWhen(data.departureIso, locale);
  const minutes = data.arrivalMinutes ?? 30;
  const ticketUrl = safeUrl(data.ticketUrl);
  const pdfUrl = safeUrl(data.pdfUrl);
  const qrUrl = safeUrl(data.qrUrl);
  const agencyLogo = safeUrl(data.agencyLogoUrl);
  const eatalyftLogo = safeUrl(data.eatalyftLogoUrl);
  const subject = L.subject[kind](`${w.short} ${w.time}`, data.origin, data.destination);
  const amount = formatXaf(data.amountXaf, locale);
  const strike = kind === 'cancellation' ? 'text-decoration:line-through;' : '';

  const agencyBlock = agencyLogo
    ? `<img src="${esc(agencyLogo)}" width="44" height="44" alt="${esc(L.logoAlt(data.agencyName))}" style="display:block;border:0;border-radius:10px;width:44px;height:44px;object-fit:contain;font:700 13px/44px Poppins,Arial,sans-serif;color:#0A0A0A;text-align:center">`
    : `<div style="width:44px;height:44px;border-radius:12px;background:${RED};color:#fff;text-align:center;font:700 16px/44px Poppins,Arial,sans-serif" aria-hidden="true">${esc(initials(data.agencyName))}</div>`;
  const eatalyftBlock = eatalyftLogo
    ? `<img src="${esc(eatalyftLogo)}" height="28" alt="Eatalyft" style="border:0;height:28px;width:auto;font:800 20px/28px Poppins,Arial,sans-serif;color:#DC2626">`
    : `<span style="font:800 20px/1 Poppins,Arial,sans-serif;color:${RED}">Eatalyft</span>`;

  const details = [
    row(L.labels.passenger, data.passengerName),
    row(L.labels.ticket, data.ticketRef),
    row(L.labels.seats, data.seats.join(', ')),
    data.busId ? row(L.labels.bus, data.busId) : '',
    data.boardingPoint ? row(L.labels.boarding, data.boardingPoint) : '',
    data.paymentMethod ? row(L.labels.payment, data.paymentMethod) : '',
    row(kind === 'cancellation' ? L.labels.amount : L.labels.amount, amount),
    kind === 'cancellation' && data.refundAmountXaf != null ? row(L.labels.refund, formatXaf(data.refundAmountXaf, locale)) : '',
  ].join('');

  const qr = qrUrl && kind !== 'cancellation'
    ? `<td class="ey-qr" align="center" valign="top" style="width:150px;padding:0 0 0 16px"><img src="${esc(qrUrl)}" width="132" height="132" alt="${esc(L.qrAlt(data.ticketRef))}" style="display:block;width:132px;height:132px;max-width:132px;border:1px solid ${LINE};border-radius:12px;background:#fff;padding:6px"><div style="font:600 11px/1.4 Poppins,Arial,sans-serif;color:${MUTED};padding-top:6px;word-break:break-all">${esc(data.ticketRef)}</div></td>`
    : '';

  const button = (href: string, label: string, primary: boolean) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-block;margin:0 6px 8px 0"><tr><td align="center" bgcolor="${primary ? RED : '#FFFFFF'}" style="background:${primary ? RED : '#FFFFFF'};border-radius:12px;${primary ? '' : `border:1px solid ${RED};`}"><a href="${esc(href)}" target="_blank" style="display:inline-block;padding:13px 22px;font:600 15px/1 Poppins,Arial,sans-serif;color:${primary ? '#FFFFFF' : RED_TEXT};text-decoration:none;border-radius:12px">${esc(label)}</a></td></tr></table>`;
  const buttons = kind === 'cancellation' ? '' : `${ticketUrl ? button(ticketUrl, L.viewTicket, true) : ''}${pdfUrl ? button(pdfUrl, L.downloadPdf, false) : ''}`;

  const note = kind === 'cancellation' ? L.noteCancel : L.note(minutes);
  const support = `${esc(L.help)} <a href="mailto:${esc(data.supportEmail)}" style="color:${RED_TEXT};text-decoration:underline">${esc(data.supportEmail)}</a>${data.supportPhone ? ` · ${esc(data.supportPhone)}` : ''}`;

  const html = `<!doctype html>
<html lang="${L.lang}" dir="${L.dir}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(subject)}</title>
<style>
  body{margin:0;padding:0;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
  table{border-collapse:collapse}
  a{text-decoration:underline}
  @media only screen and (max-width:520px){
    .ey-wrap{width:100%!important}.ey-pad{padding-left:18px!important;padding-right:18px!important}
    .ey-stack{display:block!important;width:100%!important}.ey-qr{display:block!important;width:100%!important;padding:16px 0 0 0!important;text-align:center!important}
    .ey-route{font-size:22px!important}
  }
  @media (prefers-color-scheme:dark){
    .ey-bg{background:#0B0B0D!important}.ey-card{background:#17171A!important;border-color:#2A2A2F!important}
    .ey-text{color:#F5F5F6!important}.ey-muted{color:#B4B4BC!important}.ey-line{border-color:#2A2A2F!important}
    .ey-note{background:#2A1416!important;color:#F5F5F6!important}
  }
</style>
</head>
<body class="ey-bg" style="margin:0;padding:0;background:${BG}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${esc(L.preheader[kind])}&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="ey-bg" style="background:${BG}"><tr><td align="center" style="padding:24px 12px">
 <table role="presentation" class="ey-wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px">
  <tr><td style="height:6px;background:${RED};border-radius:16px 16px 0 0;font-size:0;line-height:0">&nbsp;</td></tr>
  <tr><td class="ey-card ey-pad" style="background:#FFFFFF;border:1px solid ${LINE};border-top:0;border-radius:0 0 16px 16px;padding:22px 28px 26px">
   <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
     <td width="60" valign="middle">${agencyBlock}</td>
     <td valign="middle" class="ey-text" style="padding-left:12px;font:700 15px/1.3 Poppins,Arial,sans-serif;color:${INK}">${esc(data.agencyName)}</td>
     <td align="right" valign="middle">${eatalyftBlock}</td>
   </tr></table>
   <h1 class="ey-text" style="margin:26px 0 8px;font:700 26px/1.2 Poppins,Arial,sans-serif;color:${INK}">${kind === 'confirmation' ? '✓ ' : ''}${esc(L.title[kind])}</h1>
   <p class="ey-muted" style="margin:0 0 20px;font:400 15px/1.55 Poppins,Arial,sans-serif;color:${MUTED}">${esc(L.intro[kind](data.passengerName))}</p>

   <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="ey-line" style="border:1px solid ${LINE};border-radius:14px"><tr><td style="padding:18px 18px 8px">
     <div class="ey-route ey-text" style="font:700 26px/1.2 Poppins,Arial,sans-serif;color:${INK};${strike}">${esc(data.origin)} <span style="color:${RED}">→</span> ${esc(data.destination)}</div>
     <div class="ey-muted" style="font:500 14px/1.5 Poppins,Arial,sans-serif;color:${MUTED};padding-top:4px;${strike}">${esc(L.labels.departure)}: <strong class="ey-text" style="color:${INK}">${esc(w.date)}, ${esc(w.time)}</strong></div>
   </td></tr>
   <tr><td style="padding:0 18px"><div class="ey-line" style="border-top:2px dashed ${LINE};height:0;line-height:0;font-size:0">&nbsp;</div></td></tr>
   <tr><td style="padding:8px 18px 14px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
     <td class="ey-stack" valign="top"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${details}</table></td>${qr}
   </tr></table></td></tr></table>

   <div style="padding-top:20px">${buttons}</div>
   <div class="ey-note" style="margin-top:14px;padding:14px 16px;background:#FEF2F2;border-radius:12px;font:400 13px/1.55 Poppins,Arial,sans-serif;color:${INK}">${esc(note)}</div>
   <p class="ey-muted" style="margin:18px 0 0;font:400 13px/1.55 Poppins,Arial,sans-serif;color:${MUTED}">${support}</p>
  </td></tr>
  <tr><td align="center" class="ey-muted" style="padding:16px 8px 0;font:400 12px/1.6 Poppins,Arial,sans-serif;color:${MUTED}">${esc(L.sentTo(data.recipientEmail))}<br>${esc(L.footer)}</td></tr>
 </table>
</td></tr></table>
</body></html>`;

  const text = [
    `${L.title[kind].toUpperCase()}  |  ${data.agencyName}`,
    '',
    L.intro[kind](data.passengerName),
    '',
    `${data.origin} -> ${data.destination}`,
    `${L.labels.departure}: ${w.date}, ${w.time}`,
    `${L.labels.passenger}: ${data.passengerName}`,
    `${L.labels.ticket}: ${data.ticketRef}`,
    `${L.labels.seats}: ${data.seats.join(', ')}`,
    data.busId ? `${L.labels.bus}: ${data.busId}` : '',
    data.boardingPoint ? `${L.labels.boarding}: ${data.boardingPoint}` : '',
    data.paymentMethod ? `${L.labels.payment}: ${data.paymentMethod}` : '',
    `${L.labels.amount}: ${amount}`,
    kind === 'cancellation' && data.refundAmountXaf != null ? `${L.labels.refund}: ${formatXaf(data.refundAmountXaf, locale)}` : '',
    kind === 'cancellation' && data.refundNote ? data.refundNote : '',
    '',
    kind !== 'cancellation' && ticketUrl ? `${L.viewTicket}: ${ticketUrl}` : '',
    kind !== 'cancellation' && pdfUrl ? `${L.downloadPdf}: ${pdfUrl}` : '',
    '',
    note,
    '',
    `${L.help} ${data.supportEmail}${data.supportPhone ? ' / ' + data.supportPhone : ''}`,
    L.footer,
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');

  return { subject, html, text };
}
