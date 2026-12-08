import type {
  EmailEvent,
  EventVariablesMap,
  RenderedEmail,
  BaseTemplateVariables,
} from './types';

// ── Design Tokens ────────────────────────────────────────────────────────────

const BRAND_RED = '#f20d0d';
const BRAND_DARK = '#1c2434';
const BG_GRAY = '#f8fafc';
const BORDER_COLOR = '#e2e8f0';

// ── Helpers ──────────────────────────────────────────────────────────────────

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAmount(amount: number | string | undefined, currency = 'XAF'): string {
  if (amount === undefined || amount === null) return `0 ${currency}`;
  const num = typeof amount === 'number' ? amount : Number.parseFloat(String(amount).replace(/[^0-9.-]/g, ''));
  if (Number.isNaN(num)) return `${amount} ${currency}`;
  return `${num.toLocaleString('fr-FR')} ${currency}`;
}

function baseLayout(content: string, previewText: string): string {
  const year = new Date().getFullYear();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>EataLyft</title>
  <meta name="description" content="${escapeHtml(previewText)}">
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; background-color: #f1f5f9; color: ${BRAND_DARK}; }
    .wrapper { padding: 32px 16px; }
    .container { max-width: 580px; margin: 0 auto; background: #ffffff; border-radius: 16px; overflow: hidden; border: 1px solid ${BORDER_COLOR}; box-shadow: 0 4px 20px rgba(0,0,0,0.05); }
    .header { padding: 32px 24px; text-align: center; background-color: ${BRAND_DARK}; }
    .header-logo { font-size: 22px; font-weight: 900; color: #ffffff; letter-spacing: -0.02em; text-transform: uppercase; }
    .header-sub { color: rgba(255,255,255,0.6); font-size: 11px; letter-spacing: 0.15em; margin: 6px 0 0; text-transform: uppercase; }
    .content { padding: 32px 28px; line-height: 1.6; }
    .badge-success { display: inline-block; padding: 6px 14px; background: #ecfdf5; color: #047857; border-radius: 8px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 16px; }
    .badge-failed { display: inline-block; padding: 6px 14px; background: #fef2f2; color: #b91c1c; border-radius: 8px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 16px; }
    .badge-info { display: inline-block; padding: 6px 14px; background: #eff6ff; color: #1d4ed8; border-radius: 8px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 16px; }
    .badge-warning { display: inline-block; padding: 6px 14px; background: #fffbeb; color: #b45309; border-radius: 8px; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 16px; }
    h2 { font-size: 22px; font-weight: 800; margin: 0 0 12px; color: ${BRAND_DARK}; }
    p { margin: 0 0 16px; color: #475569; font-size: 14px; }
    .card { background: ${BG_GRAY}; border-radius: 12px; border: 1px solid ${BORDER_COLOR}; padding: 18px 20px; margin: 20px 0; }
    .card-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #eef2f6; font-size: 13px; }
    .card-row:last-child { border-bottom: none; }
    .card-label { color: #64748b; font-weight: 600; text-transform: uppercase; font-size: 11px; letter-spacing: 0.05em; }
    .card-value { color: ${BRAND_DARK}; font-weight: 700; text-align: right; }
    .card-total { font-size: 16px; font-weight: 900; color: ${BRAND_DARK}; border-top: 2px solid ${BORDER_COLOR}; margin-top: 8px; padding-top: 12px; }
    .btn { display: inline-block; padding: 12px 28px; background-color: ${BRAND_RED}; color: #ffffff !important; text-decoration: none; border-radius: 8px; font-weight: 700; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; margin-top: 20px; }
    .footer { padding: 24px; text-align: center; font-size: 11px; color: #94a3b8; background-color: ${BG_GRAY}; border-top: 1px solid ${BORDER_COLOR}; }
    .footer a { color: #64748b; text-decoration: underline; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="container">
      <div class="header">
        <div class="header-logo">⚡ EATALYFT</div>
        <p class="header-sub">Fintech &amp; Urban Mobility</p>
      </div>
      <div class="content">
        ${content}
      </div>
      <div class="footer">
        © ${year} EataLyft Technologies Ltd · Cameroun<br/>
        Besoin d'aide ? Contactez notre support : <a href="mailto:support@eatalyft.cm">support@eatalyft.cm</a>
      </div>
    </div>
  </div>
</body>
</html>`;
}

// ── Event Renderers ──────────────────────────────────────────────────────────

export function renderEmailTemplate<E extends EmailEvent>(
  event: E,
  vars: EventVariablesMap[E]
): RenderedEmail {
  const name = vars.recipientName ? escapeHtml(vars.recipientName) : 'Cher client';
  const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);

  switch (event) {
    // ── PayCore Payments ─────────────────────────────────────────────────────
    case 'PAYMENT_CREATED': {
      const p = vars as EventVariablesMap['PAYMENT_CREATED'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Paiement Initialisé — ${amt} [${p.reference}]`;
      const preview = `Votre transaction ${p.reference} de ${amt} a été initialisée.`;
      const html = baseLayout(`
        <div class="badge-info">Paiement Initialisé</div>
        <h2>Bonjour ${name},</h2>
        <p>Une demande de paiement a été initiée sur votre compte EataLyft.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          <div class="card-row"><span class="card-label">Service</span><span class="card-value">${escapeHtml(p.service || 'PayCore')}</span></div>
          <div class="card-row"><span class="card-label">Montant</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Date</span><span class="card-value">${escapeHtml(p.date || nowStr)}</span></div>
        </div>
        <p>Veuillez valider le paiement sur votre téléphone ou suivre les instructions affichées.</p>
      `, preview);
      const text = `EataLyft — Paiement Initialisé\n\nBonjour ${name},\nVotre demande de paiement (${p.reference}) de ${amt} a été initialisée.\nDate: ${p.date || nowStr}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'PAYMENT_PENDING': {
      const p = vars as EventVariablesMap['PAYMENT_PENDING'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Paiement en attente — ${amt} [${p.reference}]`;
      const preview = `Votre paiement ${p.reference} est en cours de traitement.`;
      const html = baseLayout(`
        <div class="badge-warning">Traitement en cours</div>
        <h2>Bonjour ${name},</h2>
        <p>Votre paiement est actuellement en cours de confirmation par l'opérateur.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          <div class="card-row"><span class="card-label">Montant</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Statut</span><span class="card-value">En attente de validation</span></div>
        </div>
        <p>Dès confirmation par le réseau, votre transaction sera automatiquement validée.</p>
      `, preview);
      const text = `EataLyft — Paiement en attente\n\nBonjour ${name},\nVotre paiement (${p.reference}) de ${amt} est en cours de traitement.\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'PAYMENT_SUCCESSFUL': {
      const p = vars as EventVariablesMap['PAYMENT_SUCCESSFUL'];
      const amt = formatAmount(p.amount, p.currency);
      const fee = p.fee ? formatAmount(p.fee, p.currency) : '0 XAF';
      const total = p.totalPaid ? formatAmount(p.totalPaid, p.currency) : amt;
      const subject = `Paiement Réussi — ${amt} [${p.reference}]`;
      const preview = `Votre paiement de ${amt} a été confirmé avec succès.`;
      const html = baseLayout(`
        <div class="badge-success">Paiement Réussi</div>
        <h2>Bonjour ${name},</h2>
        <p>Nous vous confirmons la bonne réception de votre paiement.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          <div class="card-row"><span class="card-label">Montant net</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Frais</span><span class="card-value">${fee}</span></div>
          <div class="card-row card-total"><span class="card-label">Total payé</span><span class="card-value">${total}</span></div>
          <div class="card-row"><span class="card-label">Date</span><span class="card-value">${escapeHtml(p.date || nowStr)}</span></div>
          ${p.updatedBalance ? `<div class="card-row"><span class="card-label">Nouveau Solde</span><span class="card-value">${formatAmount(p.updatedBalance, p.currency)}</span></div>` : ''}
        </div>
        <p>Merci de votre confiance en EataLyft.</p>
      `, preview);
      const text = `EataLyft — Paiement Réussi\n\nBonjour ${name},\nVotre paiement de ${amt} a été validé avec succès.\nRéférence: ${p.reference}\nTotal: ${total}\nDate: ${p.date || nowStr}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'PAYMENT_FAILED': {
      const p = vars as EventVariablesMap['PAYMENT_FAILED'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Échec de Paiement [${p.reference}]`;
      const preview = `Votre tentative de paiement ${p.reference} n'a pas pu aboutir.`;
      const html = baseLayout(`
        <div class="badge-failed">Paiement Non Abouti</div>
        <h2>Bonjour ${name},</h2>
        <p>Votre tentative de paiement n'a pas pu être finalisée.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          <div class="card-row"><span class="card-label">Montant</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Motif</span><span class="card-value">${escapeHtml(p.failureReason || 'Annulé ou délai dépassé')}</span></div>
          <div class="card-row"><span class="card-label">Date</span><span class="card-value">${escapeHtml(p.date || nowStr)}</span></div>
        </div>
        <p>Aucun montant n'a été prélevé. Vous pouvez réitérer l'opération à tout moment depuis l'application.</p>
      `, preview);
      const text = `EataLyft — Échec de Paiement\n\nBonjour ${name},\nVotre paiement (${p.reference}) de ${amt} a échoué.\nMotif: ${p.failureReason || 'Annulé ou délai dépassé'}\nDate: ${p.date || nowStr}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    // ── Deposits ─────────────────────────────────────────────────────────────
    case 'DEPOSIT_SUCCESSFUL': {
      const p = vars as EventVariablesMap['DEPOSIT_SUCCESSFUL'];
      const amt = formatAmount(p.amount, p.currency);
      const fee = p.fee ? formatAmount(p.fee, p.currency) : '0 XAF';
      const total = p.totalPaid ? formatAmount(p.totalPaid, p.currency) : amt;
      const subject = `Dépôt Réussi — ${amt}`;
      const preview = `Votre portefeuille EataLyft a été crédité de ${amt}.`;
      const html = baseLayout(`
        <div class="badge-success">Dépôt Réussi</div>
        <h2>Bonjour ${name},</h2>
        <p>Votre portefeuille EataLyft a été crédité avec succès.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Montant crédité</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Frais EataLyft</span><span class="card-value">${fee}</span></div>
          <div class="card-row card-total"><span class="card-label">Total débité</span><span class="card-value">${total}</span></div>
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          <div class="card-row"><span class="card-label">Date</span><span class="card-value">${escapeHtml(p.date || nowStr)}</span></div>
          ${p.updatedBalance !== undefined ? `<div class="card-row"><span class="card-label">Nouveau solde</span><span class="card-value">${formatAmount(p.updatedBalance, p.currency)}</span></div>` : ''}
        </div>
        <p>Vos fonds sont immédiatement disponibles pour tous les services EataLyft.</p>
      `, preview);
      const text = `EataLyft — Dépôt Réussi\n\nBonjour ${name},\nVotre portefeuille EataLyft a été crédité avec succès.\nMontant: ${amt}\nFrais: ${fee}\nTotal: ${total}\nRéférence: ${p.reference}\nDate: ${p.date || nowStr}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'DEPOSIT_FAILED': {
      const p = vars as EventVariablesMap['DEPOSIT_FAILED'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Échec de recharge portefeuille [${p.reference}]`;
      const preview = `Votre tentative de dépôt n'a pas pu être complétée.`;
      const html = baseLayout(`
        <div class="badge-failed">Échec de Rechargement</div>
        <h2>Bonjour ${name},</h2>
        <p>La recharge de votre portefeuille EataLyft a échoué.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Montant demandé</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          <div class="card-row"><span class="card-label">Motif</span><span class="card-value">${escapeHtml(p.failureReason || 'Paiement non confirmé')}</span></div>
          <div class="card-row"><span class="card-label">Date</span><span class="card-value">${escapeHtml(p.date || nowStr)}</span></div>
        </div>
        <p>Votre compte n'a pas été débité. Veuillez vérifier votre solde Mobile Money et réessayer.</p>
      `, preview);
      const text = `EataLyft — Échec de Rechargement\n\nBonjour ${name},\nLa recharge de votre portefeuille (${p.reference}) de ${amt} a échoué.\nMotif: ${p.failureReason || 'Paiement non confirmé'}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    // ── Withdrawals / Payouts ────────────────────────────────────────────────
    case 'PAYOUT_CREATED': {
      const p = vars as EventVariablesMap['PAYOUT_CREATED'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Demande de retrait initiée — ${amt}`;
      const preview = `Votre demande de retrait de ${amt} vers ${p.destination} a été enregistrée.`;
      const html = baseLayout(`
        <div class="badge-info">Retrait Initié</div>
        <h2>Bonjour ${name},</h2>
        <p>Votre demande de retrait de fonds a été prise en compte.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Montant</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Destination</span><span class="card-value">${escapeHtml(p.destination)}</span></div>
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          <div class="card-row"><span class="card-label">Statut</span><span class="card-value">En cours de traitement</span></div>
        </div>
        <p>Le virement vers votre compte de destination est en cours de validation.</p>
      `, preview);
      const text = `EataLyft — Retrait Initié\n\nBonjour ${name},\nVotre demande de retrait de ${amt} vers ${p.destination} est en cours de traitement.\nRéférence: ${p.reference}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'PAYOUT_PENDING': {
      const p = vars as EventVariablesMap['PAYOUT_PENDING'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Retrait en attente de déblocage — ${amt}`;
      const preview = `Votre retrait de ${amt} est en cours de déblocage.`;
      const html = baseLayout(`
        <div class="badge-warning">Virement en cours</div>
        <h2>Bonjour ${name},</h2>
        <p>Votre virement est actuellement en file d'attente auprès du réseau de paiement.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Montant</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Destination</span><span class="card-value">${escapeHtml(p.destination)}</span></div>
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
        </div>
        <p>Vous recevrez une confirmation dès que l'opérateur aura finalisé le virement.</p>
      `, preview);
      const text = `EataLyft — Retrait en attente\n\nBonjour ${name},\nVotre retrait de ${amt} est en cours de déblocage vers ${p.destination}.\nRéférence: ${p.reference}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'PAYOUT_SUCCESSFUL': {
      const p = vars as EventVariablesMap['PAYOUT_SUCCESSFUL'];
      const amt = formatAmount(p.amount, p.currency);
      const fee = p.fee ? formatAmount(p.fee, p.currency) : '0 XAF';
      const subject = `Retrait Effectué avec Succès — ${amt}`;
      const preview = `Votre retrait de ${amt} a été transféré avec succès.`;
      const html = baseLayout(`
        <div class="badge-success">Retrait Confirmé</div>
        <h2>Bonjour ${name},</h2>
        <p>Votre virement a été transféré avec succès vers votre compte de destination.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Montant transféré</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Frais</span><span class="card-value">${fee}</span></div>
          <div class="card-row"><span class="card-label">Destination</span><span class="card-value">${escapeHtml(p.destination)}</span></div>
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          <div class="card-row"><span class="card-label">Statut</span><span class="card-value">Succès</span></div>
          <div class="card-row"><span class="card-label">Date</span><span class="card-value">${escapeHtml(p.date || nowStr)}</span></div>
        </div>
        <p>Les fonds sont immédiatement disponibles sur votre numéro / compte bénéficiaire.</p>
      `, preview);
      const text = `EataLyft — Retrait Effectué\n\nBonjour ${name},\nVotre retrait de ${amt} a été envoyé avec succès vers ${p.destination}.\nFrais: ${fee}\nRéférence: ${p.reference}\nDate: ${p.date || nowStr}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'PAYOUT_FAILED': {
      const p = vars as EventVariablesMap['PAYOUT_FAILED'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Échec de Retrait [${p.reference}]`;
      const preview = `Votre demande de retrait de ${amt} n'a pas pu être effectuée.`;
      const html = baseLayout(`
        <div class="badge-failed">Échec de Retrait</div>
        <h2>Bonjour ${name},</h2>
        <p>Votre demande de retrait vers ${escapeHtml(p.destination)} n'a pas pu aboutir.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Montant</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Destination</span><span class="card-value">${escapeHtml(p.destination)}</span></div>
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          <div class="card-row"><span class="card-label">Statut</span><span class="card-value">Échec</span></div>
          <div class="card-row"><span class="card-label">Motif</span><span class="card-value">${escapeHtml(p.failureReason || 'Rejet opérateur ou numéro invalide')}</span></div>
        </div>
        <div style="background:#fef2f2;border-left:4px solid #ef4444;padding:12px 16px;border-radius:4px;margin:16px 0;">
          <p style="margin:0;color:#991b1b;font-weight:600;">Vos fonds ont été intégralement restitués sur votre solde disponible EataLyft.</p>
        </div>
        <p>Veuillez vérifier les informations de votre compte récepteur ou contacter le support.</p>
      `, preview);
      const text = `EataLyft — Échec de Retrait\n\nBonjour ${name},\nVotre demande de retrait de ${amt} vers ${p.destination} a échoué.\nMotif: ${p.failureReason || 'Rejet opérateur ou numéro invalide'}\n\nVos fonds ont été restitués sur votre solde disponible.\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    // ── Refunds ──────────────────────────────────────────────────────────────
    case 'REFUND_CREATED':
    case 'REFUND_SUCCESSFUL': {
      const p = vars as EventVariablesMap['REFUND_SUCCESSFUL'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Remboursement Confirmé — ${amt} [${p.reference}]`;
      const preview = `Un remboursement de ${amt} a été émis sur votre compte.`;
      const html = baseLayout(`
        <div class="badge-success">Remboursement Validé</div>
        <h2>Bonjour ${name},</h2>
        <p>Un remboursement a été effectué en votre faveur.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Montant remboursé</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          ${p.originalReference ? `<div class="card-row"><span class="card-label">Transaction initiale</span><span class="card-value">${escapeHtml(p.originalReference)}</span></div>` : ''}
          ${p.reason ? `<div class="card-row"><span class="card-label">Motif</span><span class="card-value">${escapeHtml(p.reason)}</span></div>` : ''}
          <div class="card-row"><span class="card-label">Date</span><span class="card-value">${escapeHtml(p.date || nowStr)}</span></div>
        </div>
        <p>Le montant a été crédité sur votre moyen de paiement ou votre portefeuille EataLyft.</p>
      `, preview);
      const text = `EataLyft — Remboursement Confirmé\n\nBonjour ${name},\nUn remboursement de ${amt} (${p.reference}) a été crédité sur votre compte.\nDate: ${p.date || nowStr}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'REFUND_FAILED': {
      const p = vars as EventVariablesMap['REFUND_FAILED'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Échec de Remboursement [${p.reference}]`;
      const preview = `Le traitement de votre remboursement ${p.reference} a rencontré une anomalie.`;
      const html = baseLayout(`
        <div class="badge-failed">Échec de Remboursement</div>
        <h2>Bonjour ${name},</h2>
        <p>Le virement de votre remboursement n'a pas pu aboutir automatiquement.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Montant</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          ${p.reason ? `<div class="card-row"><span class="card-label">Motif</span><span class="card-value">${escapeHtml(p.reason)}</span></div>` : ''}
        </div>
        <p>Notre équipe support a été notifiée et traite la régularisation manuellement.</p>
      `, preview);
      const text = `EataLyft — Échec de Remboursement\n\nBonjour ${name},\nLe remboursement de ${amt} (${p.reference}) a rencontré une anomalie.\nNotre support prend le relais.\nContact: support@eatalyft.cm`;
      return { subject, html, text };
    }

    // ── KYC ──────────────────────────────────────────────────────────────────
    case 'KYC_STARTED': {
      const p = vars as EventVariablesMap['KYC_STARTED'];
      const subject = `Vérification d'Identité Initiée`;
      const preview = `Votre session de vérification d'identité Didit a commencé.`;
      const html = baseLayout(`
        <div class="badge-info">KYC Initié</div>
        <h2>Bonjour ${name},</h2>
        <p>Vous avez démarré le processus de vérification d'identité sur EataLyft.</p>
        <p>Afin de débloquer vos plafonds de retrait et d'accéder à l'ensemble des services certifiés, veuillez soumettre votre pièce d'identité officielle.</p>
        ${p.verificationUrl ? `<a href="${escapeHtml(p.verificationUrl)}" class="btn">Continuer la vérification →</a>` : ''}
      `, preview);
      const text = `EataLyft — Vérification d'Identité Initiée\n\nBonjour ${name},\nVotre session de vérification d'identité est ouverte.\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'KYC_IN_REVIEW': {
      const subject = `Dossier d'Identité en Cours d'Examen`;
      const preview = `Vos documents d'identité sont en cours d'analyse.`;
      const html = baseLayout(`
        <div class="badge-warning">Examen en cours</div>
        <h2>Bonjour ${name},</h2>
        <p>Nous avons bien reçu vos documents d'identité. Notre système de conformité procède actuellement à leur examen approfondi.</p>
        <p>Cette étape prend généralement entre quelques minutes et 24 heures. Vous recevrez une notification dès validation.</p>
      `, preview);
      const text = `EataLyft — Examen KYC en cours\n\nBonjour ${name},\nVos documents d'identité sont en cours d'analyse.\nVous serez notifié dès finalisation.\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'KYC_VERIFIED': {
      const p = vars as EventVariablesMap['KYC_VERIFIED'];
      const subject = `Compte Vérifié avec Succès — Félicitations !`;
      const preview = `Votre identité a été vérifiée avec succès. Vos plafonds sont débloqués.`;
      const html = baseLayout(`
        <div class="badge-success">Identité Vérifiée</div>
        <h2>Félicitations ${name} !</h2>
        <p>Votre vérification d'identité (KYC Tier ${p.tier || 1}) a été validée avec succès.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Statut KYC</span><span class="card-value">VÉRIFIÉ</span></div>
          <div class="card-row"><span class="card-label">Niveau (Tier)</span><span class="card-value">Tier ${p.tier || 1}</span></div>
          <div class="card-row"><span class="card-label">Retraits &amp; Limites</span><span class="card-value">Débloqués</span></div>
        </div>
        <p>Vous bénéficiez désormais d'un accès sans restriction à l'ensemble de l'écosystème financier EataLyft.</p>
      `, preview);
      const text = `EataLyft — Compte Vérifié\n\nBonjour ${name},\nVotre identité a été validée avec succès (Tier ${p.tier || 1}).\nVos plafonds sont désormais actifs.\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'KYC_REJECTED':
    case 'KYC_FAILED': {
      const p = vars as EventVariablesMap['KYC_REJECTED'];
      const subject = `Vérification d'Identité Non Validée`;
      const preview = `Votre vérification d'identité n'a pas pu être validée.`;
      const html = baseLayout(`
        <div class="badge-failed">Vérification Non Validée</div>
        <h2>Bonjour ${name},</h2>
        <p>Votre dossier de vérification d'identité n'a pas pu être validé.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Statut</span><span class="card-value">Non validé</span></div>
          ${p.reason ? `<div class="card-row"><span class="card-label">Motif</span><span class="card-value">${escapeHtml(p.reason)}</span></div>` : ''}
        </div>
        <p>Assurez-vous que votre pièce d'identité est en cours de validité, bien lisible, sans reflets, et que la photo correspond à votre selfie.</p>
        ${p.verificationUrl ? `<a href="${escapeHtml(p.verificationUrl)}" class="btn">Soumettre à nouveau →</a>` : ''}
      `, preview);
      const text = `EataLyft — Vérification Non Validée\n\nBonjour ${name},\nVotre dossier de vérification d'identité n'a pas été validé.\nMotif: ${p.reason || 'Document non conforme ou illisible'}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'KYC_EXPIRED': {
      const subject = `Session de Vérification d'Identité Expirée`;
      const preview = `Votre session de vérification d'identité est arrivée à expiration.`;
      const html = baseLayout(`
        <div class="badge-warning">Session Expirée</div>
        <h2>Bonjour ${name},</h2>
        <p>Votre session de vérification d'identité a expiré avant que les documents n'aient pu être finalisés.</p>
        <p>Vous pouvez relancer une nouvelle session en toute simplicité depuis l'application EataLyft.</p>
      `, preview);
      const text = `EataLyft — Session KYC Expirée\n\nBonjour ${name},\nVotre session de vérification a expiré.\nVous pouvez en démarrer une nouvelle depuis votre profil.\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    // ── Boxo Super-App ───────────────────────────────────────────────────────
    case 'BOXO_ORDER_CREATED': {
      const p = vars as EventVariablesMap['BOXO_ORDER_CREATED'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Commande Boxo Créée — ${escapeHtml(p.miniAppName || 'Service')} [${p.orderId}]`;
      const preview = `Votre commande ${p.orderId} a été créée sur le mini-hub Boxo.`;
      const html = baseLayout(`
        <div class="badge-info">Commande Mini-App Créée</div>
        <h2>Bonjour ${name},</h2>
        <p>Votre commande sur le service <strong>${escapeHtml(p.miniAppName || 'Boxo Service')}</strong> a bien été enregistrée.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">N° Commande</span><span class="card-value">${escapeHtml(p.orderId)}</span></div>
          <div class="card-row"><span class="card-label">Service</span><span class="card-value">${escapeHtml(p.miniAppName || 'Boxo')}</span></div>
          <div class="card-row"><span class="card-label">Montant</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
        </div>
        <p>Le paiement est en cours de traitement via PayCore.</p>
      `, preview);
      const text = `EataLyft × Boxo — Commande Créée\n\nBonjour ${name},\nCommande ${p.orderId} créée pour ${p.miniAppName || 'Boxo'}.\nMontant: ${amt}\nRéférence: ${p.reference}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'BOXO_PAYMENT_SUCCESSFUL': {
      const p = vars as EventVariablesMap['BOXO_PAYMENT_SUCCESSFUL'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Paiement Confirmé — Commande Boxo [${p.orderId}]`;
      const preview = `Votre paiement pour la commande ${p.orderId} a été validé.`;
      const html = baseLayout(`
        <div class="badge-success">Paiement Validé</div>
        <h2>Bonjour ${name},</h2>
        <p>Le paiement pour votre commande <strong>${escapeHtml(p.miniAppName || 'Service Boxo')}</strong> a été confirmé avec succès.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">N° Commande</span><span class="card-value">${escapeHtml(p.orderId)}</span></div>
          <div class="card-row"><span class="card-label">Montant Payé</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Référence</span><span class="card-value">${escapeHtml(p.reference)}</span></div>
          <div class="card-row"><span class="card-label">Statut</span><span class="card-value">PAYÉ</span></div>
        </div>
        <p>L'exécution et la livraison de votre service sont en cours d'activation.</p>
      `, preview);
      const text = `EataLyft × Boxo — Paiement Confirmé\n\nBonjour ${name},\nPaiement de ${amt} validé pour la commande ${p.orderId} (${p.miniAppName || 'Boxo'}).\nRéférence: ${p.reference}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'BOXO_PAYMENT_FAILED': {
      const p = vars as EventVariablesMap['BOXO_PAYMENT_FAILED'];
      const amt = formatAmount(p.amount, p.currency);
      const subject = `Échec de Paiement — Commande Boxo [${p.orderId}]`;
      const preview = `Le paiement pour la commande ${p.orderId} a échoué.`;
      const html = baseLayout(`
        <div class="badge-failed">Paiement Non Abouti</div>
        <h2>Bonjour ${name},</h2>
        <p>Le règlement de votre commande <strong>${escapeHtml(p.miniAppName || 'Service Boxo')}</strong> n'a pas pu être validé.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">N° Commande</span><span class="card-value">${escapeHtml(p.orderId)}</span></div>
          <div class="card-row"><span class="card-label">Montant</span><span class="card-value">${amt}</span></div>
          <div class="card-row"><span class="card-label">Motif</span><span class="card-value">${escapeHtml(p.failureReason || 'Paiement non confirmé')}</span></div>
        </div>
        <p>Aucun débit n'a été conservé. Vous pouvez renouveler la commande depuis le super-app EataLyft.</p>
      `, preview);
      const text = `EataLyft × Boxo — Échec de Paiement\n\nBonjour ${name},\nPaiement non abouti pour la commande ${p.orderId} (${amt}).\nMotif: ${p.failureReason || 'Non confirmé'}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'BOXO_FULFILLMENT_SUCCESSFUL': {
      const p = vars as EventVariablesMap['BOXO_FULFILLMENT_SUCCESSFUL'];
      const subject = `Service Activé — Commande Boxo [${p.orderId}]`;
      const preview = `Votre service ${p.miniAppName || 'Boxo'} est désormais actif.`;
      const html = baseLayout(`
        <div class="badge-success">Service Activé</div>
        <h2>Bonjour ${name},</h2>
        <p>Votre commande sur <strong>${escapeHtml(p.miniAppName || 'Boxo Service')}</strong> a été activée et livrée avec succès !</p>
        <div class="card">
          <div class="card-row"><span class="card-label">N° Commande</span><span class="card-value">${escapeHtml(p.orderId)}</span></div>
          <div class="card-row"><span class="card-label">Service</span><span class="card-value">${escapeHtml(p.miniAppName || 'Boxo')}</span></div>
          <div class="card-row"><span class="card-label">Statut</span><span class="card-value">LIVRÉ / ACTIF</span></div>
          ${p.fulfillmentDetails ? `<div class="card-row"><span class="card-label">Détails</span><span class="card-value">${escapeHtml(p.fulfillmentDetails)}</span></div>` : ''}
        </div>
        <p>Merci d'utiliser le super-app EataLyft.</p>
      `, preview);
      const text = `EataLyft × Boxo — Service Activé\n\nBonjour ${name},\nVotre commande ${p.orderId} (${p.miniAppName || 'Boxo'}) a été livrée et activée avec succès !\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'BOXO_FULFILLMENT_FAILED': {
      const p = vars as EventVariablesMap['BOXO_FULFILLMENT_FAILED'];
      const subject = `Incident d'activation — Commande Boxo [${p.orderId}]`;
      const preview = `L'activation de votre service ${p.miniAppName || 'Boxo'} a rencontré un problème.`;
      const html = baseLayout(`
        <div class="badge-failed">Incident d'activation</div>
        <h2>Bonjour ${name},</h2>
        <p>Une anomalie est survenue lors de l'activation de votre commande <strong>${escapeHtml(p.miniAppName || 'Boxo Service')}</strong>.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">N° Commande</span><span class="card-value">${escapeHtml(p.orderId)}</span></div>
          <div class="card-row"><span class="card-label">Motif</span><span class="card-value">${escapeHtml(p.failureReason || 'Échec de fulfillment partenaire')}</span></div>
        </div>
        <p>Si votre compte a été débité, un remboursement automatique est engagé ou notre équipe support traitera le déblocage sous 24h.</p>
      `, preview);
      const text = `EataLyft × Boxo — Incident d'activation\n\nBonjour ${name},\nL'activation de la commande ${p.orderId} (${p.miniAppName || 'Boxo'}) a échoué.\nMotif: ${p.failureReason || 'Échec de fulfillment'}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    case 'BOXO_ADMIN_ALERT': {
      const p = vars as EventVariablesMap['BOXO_ADMIN_ALERT'];
      const subject = `[Boxo Alert] ${p.code} — ${p.orderPaymentId || 'unknown'}`;
      const preview = `Alerte Boxo : ${p.code}`;
      const html = baseLayout(`
        <div class="badge-failed">ALERT ADMIN — BOXO</div>
        <h2>Alerte de traitement Boxo</h2>
        <p>Une anomalie de traitement a été détectée sur l'infrastructure Boxo. L'équipe technique a été notifiée.</p>
        <div class="card">
          <div class="card-row"><span class="card-label">Code</span><span class="card-value">${escapeHtml(p.code)}</span></div>
          <div class="card-row"><span class="card-label">Order Payment ID</span><span class="card-value">${escapeHtml(p.orderPaymentId || 'unknown')}</span></div>
          ${p.paymentStatus ? `<div class="card-row"><span class="card-label">Payment Status</span><span class="card-value">${escapeHtml(p.paymentStatus)}</span></div>` : ''}
        </div>
        <div style="background:#fef2f2;border-left:4px solid #ef4444;padding:12px 16px;border-radius:4px;margin:16px 0;">
          <p style="margin:0;color:#991b1b;font-weight:600;">Message : ${escapeHtml(p.message)}</p>
        </div>
        ${p.details ? `<div style="background:#f8fafc;border:1px solid #e2e8f0;padding:12px 16px;border-radius:4px;margin:16px 0;"><p style="margin:0;color:#475569;font-size:12px;font-family:monospace;white-space:pre-wrap;">${escapeHtml(p.details)}</p></div>` : ''}
        <p>Consulter le dead-letter queue dans l'admin console pour traiter l'incident.</p>
      `, preview);
      const text = `EataLyft × Boxo — Alert Admin\n\nCode: ${p.code}\nOrder Payment ID: ${p.orderPaymentId || 'unknown'}\nPayment Status: ${p.paymentStatus || 'unknown'}\n\nMessage: ${p.message}\n\nDetails: ${p.details || 'none'}\n\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }

    default: {
      const subject = `Notification EataLyft`;
      const preview = `Notification importante concernant votre compte EataLyft.`;
      const html = baseLayout(`
        <div class="badge-info">Notification</div>
        <h2>Bonjour ${name},</h2>
        <p>Vous avez reçu une notification concernant votre compte.</p>
      `, preview);
      const text = `EataLyft — Notification\n\nBonjour ${name},\nVous avez reçu une mise à jour sur votre compte.\nSupport: support@eatalyft.cm`;
      return { subject, html, text };
    }
  }
}
