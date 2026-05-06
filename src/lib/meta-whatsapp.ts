/**
 * @fileOverview EataLyft — Meta WhatsApp Cloud API Client (sole transport layer)
 *
 * All outbound WhatsApp messaging now goes exclusively through the Meta Graph API.
 * WAHA self-hosted gateway has been retired.
 *
 * Required env:
 *   WHATSAPP_TOKEN    — long-lived system-user access token
 *   PHONE_NUMBER_ID   — Meta phone-number ID from the developer console
 *
 * Template messages (buildTemplateMessage) are localised Cameroonian French.
 */

const GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v19.0';
const GRAPH_URL     = `https://graph.facebook.com/${GRAPH_VERSION}`;

const TOKEN    = () => process.env.WHATSAPP_TOKEN || '';
const PHONE_ID = () => process.env.PHONE_NUMBER_ID || '';

/* ── Types ──────────────────────────────────────────────────────────────────── */

export type WaTemplate =
  | 'orderConfirmed'
  | 'orderDelivered'
  | 'orderCancelled'
  | 'rideAccepted'
  | 'rideCompleted'
  | 'rideCancelled'
  | 'busTicketBooked'
  | 'busTicketCancelled'
  | 'busQrCode'
  | 'parcelBooked'
  | 'otpCode'
  | 'driverJobAlert'
  | 'tripStatusUpdate'
  | 'walletCredited'
  | 'walletDebited'
  | 'walletTopup'
  | 'vendorNewOrder'
  | 'promoCode';

/** Backward-compat alias used by existing callers importing from waha.ts */
export type WahaTemplate = WaTemplate;
/** Alias used by meta-specific callers */
export type MetaTemplate = WaTemplate;

export interface NotificationUser {
  id: string;
  phone?: string;
  email?: string;
}
/** Backward-compat aliases */
export type WahaUser  = NotificationUser;
export type MetaUser  = NotificationUser;

export interface MetaSendResult {
  success: boolean;
  messageId?: string;
  provider: 'meta';
  error?: string;
}
/** Backward-compat alias */
export type WahaSendResult = MetaSendResult;

/* ── Template message builder ───────────────────────────────────────────────── */

type TP = Record<string, string | number>;

export function buildTemplateMessage(template: WaTemplate, p: TP): string {
  switch (template) {

    /* ── Orders ───────────────────────────────────────────────────────────── */
    case 'orderConfirmed':
      return (
        `✅ *Commande Confirmée!*\n\n` +
        `Votre commande *#${p.orderId || ''}* a été confirmée.\n` +
        `💰 Montant: *${p.total || 0} FCFA*\n` +
        `⏱ Délai estimé: ${p.eta || '30–45 min'}\n\n` +
        `Merci de choisir EataLyft! 🍔`
      );
    case 'orderDelivered':
      return (
        `🎉 *Commande Livrée!*\n\n` +
        `Votre commande *#${p.orderId || ''}* a été livrée avec succès.\n` +
        `Bonne dégustation! 🍽️\n\n` +
        `Merci pour votre confiance — EataLyft`
      );
    case 'orderCancelled':
      return (
        `❌ *Commande Annulée*\n\n` +
        `Votre commande *#${p.orderId || ''}* a été annulée.\n` +
        `Raison: ${p.reason || 'Non spécifiée'}\n\n` +
        `Contactez-nous si vous avez des questions.`
      );

    /* ── Rides ────────────────────────────────────────────────────────────── */
    case 'rideAccepted':
      return (
        `🚕 *Pilote Assigné!*\n\n` +
        `Votre course a été acceptée par *${p.driverName || 'votre pilote'}*.\n` +
        `🚗 Véhicule: ${p.plate || 'N/A'}\n` +
        `⏱ ETA: ${p.eta || 'quelques minutes'}\n\n` +
        `Suivez votre course en temps réel sur EataLyft.`
      );
    case 'rideCompleted':
      return (
        `✅ *Course Terminée!*\n\n` +
        `Votre course (Réf: ${p.tripId || ''}) est terminée.\n` +
        `💰 Montant: *${p.amount || 0} FCFA*\n\n` +
        `Merci d'avoir voyagé avec EataLyft! 🙏`
      );
    case 'rideCancelled':
      return (
        `❌ *Course Annulée*\n\n` +
        `Votre course (Réf: ${p.tripId || ''}) a été annulée.\n` +
        `Raison: ${p.reason || 'Non spécifiée'}\n\n` +
        `Réservez une nouvelle course à tout moment.`
      );

    /* ── Bus ──────────────────────────────────────────────────────────────── */
    case 'busTicketBooked':
      return (
        `🚌 *Billet Réservé!*\n\n` +
        `Votre réservation est confirmée.\n` +
        `📍 Trajet: *${p.route || ''}*\n` +
        `📅 Départ: ${p.departure || ''}\n` +
        `💺 Siège(s): ${p.seat || ''}\n` +
        `🎫 Réf: *${p.ref || ''}*\n\n` +
        `Présentez ce numéro de référence à l'embarquement.\n` +
        `Bon voyage avec EataLyft Bus! 🌟`
      );
    case 'busTicketCancelled':
      return (
        `❌ *Billet Annulé*\n\n` +
        `Votre billet (Réf: ${p.ref || ''}) a été annulé.\n` +
        `Raison: ${p.reason || 'Non spécifiée'}\n\n` +
        `Contactez le support pour un remboursement.`
      );
    case 'busQrCode':
      return (
        `🎫 *Votre Billet EataLyft Bus*\n\n` +
        `*${p.route || ''}*\n` +
        `📅 Départ: ${p.departure || ''}\n` +
        `💺 Siège(s): ${p.seat || ''}\n` +
        `👤 Passager: ${p.passengerName || ''}\n` +
        `🔖 Code: *${p.ref || ''}*\n\n` +
        `${p.ticketUrl ? `🔗 Voir billet: ${p.ticketUrl}\n\n` : ''}` +
        `Présentez ce message ou votre code *${p.ref || ''}* à l'agent de bord.\n` +
        `Bon voyage! 🚌`
      );

    /* ── Parcel ───────────────────────────────────────────────────────────── */
    case 'parcelBooked':
      return (
        `📦 *Livraison Confirmée!*\n\n` +
        `Votre livraison *#${p.parcelId || ''}* est enregistrée.\n` +
        `📍 Enlèvement: ${p.pickup || ''}\n` +
        `📍 Destination: ${p.dropoff || ''}\n` +
        `💰 Tarif: *${p.fare || 0} FCFA*\n` +
        `⏱ ETA: ${p.eta || 'sous peu'}\n\n` +
        `Suivez votre colis sur EataLyft.`
      );

    /* ── OTP ──────────────────────────────────────────────────────────────── */
    case 'otpCode':
      return (
        `🔐 *Code de Vérification EataLyft*\n\n` +
        `Votre code OTP: *${p.code || ''}*\n\n` +
        `⏱ Valide pendant *${p.minutes || '10'} minutes*.\n` +
        `Ne partagez jamais ce code avec personne.\n\n` +
        `Si vous n'avez pas demandé ce code, ignorez ce message.`
      );

    /* ── Driver job ────────────────────────────────────────────────────────── */
    case 'driverJobAlert':
      return (
        `📦 *Nouvelle Mission!*\n\n` +
        `Une nouvelle livraison est disponible près de vous.\n` +
        `📍 Enlèvement: ${p.pickupAddress || ''}\n` +
        `📏 Distance: ${p.distance || ''}km\n` +
        `💰 Récompense: *${p.reward || 0} FCFA*\n\n` +
        `Acceptez vite avant qu'un autre agent la prenne! ⚡`
      );

    /* ── Trip status ───────────────────────────────────────────────────────── */
    case 'tripStatusUpdate':
      return (
        `🚌 *Mise à jour de votre Voyage*\n\n` +
        `Statut: *${p.status || ''}*\n` +
        `${p.detail ? `Détail: ${p.detail}\n` : ''}` +
        `\nMerci de voyager avec EataLyft Bus.`
      );

    /* ── Wallet ────────────────────────────────────────────────────────────── */
    case 'walletCredited':
      return (
        `💰 *EataPay Crédité!*\n\n` +
        `Votre portefeuille a été crédité de *${p.amount || 0} FCFA*.\n` +
        `💳 Nouveau solde: *${p.newBalance || 0} FCFA*\n` +
        `🔖 Réf: ${p.ref || ''}\n\n` +
        `Merci d'utiliser EataPay!`
      );
    case 'walletDebited':
      return (
        `💸 *Débit EataPay*\n\n` +
        `Un débit de *${p.amount || 0} FCFA* a été effectué.\n` +
        `💳 Nouveau solde: *${p.newBalance || 0} FCFA*\n` +
        `🔖 Réf: ${p.ref || ''}\n\n` +
        `Si vous n'êtes pas à l'origine de cette opération, contactez le support immédiatement.`
      );
    case 'walletTopup':
      return (
        `✅ *Recharge EataPay Confirmée!*\n\n` +
        `Votre recharge de *${p.amount || 0} FCFA* a été créditée avec succès.\n` +
        `💳 Nouveau solde: *${p.newBalance || 0} FCFA*\n` +
        `🔖 Réf: ${p.ref || ''}\n` +
        `📱 Via: ${p.provider || 'Mobile Money'}\n\n` +
        `Vous pouvez maintenant utiliser EataPay pour payer vos commandes.`
      );

    /* ── Vendor new order ──────────────────────────────────────────────────── */
    case 'vendorNewOrder':
      return (
        `🔔 *Nouvelle Commande!*\n\n` +
        `Vous avez reçu une nouvelle commande *#${p.orderId || ''}*.\n` +
        `🍽️ ${p.items ? `Articles: ${p.items}` : ''}\n` +
        `💰 Montant total: *${p.total || 0} FCFA*\n` +
        `📍 Livraison: ${p.deliveryAddress || ''}\n` +
        `⏱ Préparez en: ${p.prepTime || '20 min'}\n\n` +
        `Connectez-vous à EataLyft pour accepter ou refuser la commande.`
      );

    /* ── Promo / Campaign ──────────────────────────────────────────────────── */
    case 'promoCode':
      return (
        `🎁 *Offre Spéciale EataLyft!*\n\n` +
        `${p.message || `Utilisez le code promo *${p.code || ''}* pour bénéficier de ${p.discount || ''}% de réduction.`}\n` +
        `${p.expiry ? `⏳ Expire le: ${p.expiry}\n` : ''}` +
        `${p.minOrder ? `🛒 Commande min.: ${p.minOrder} FCFA\n` : ''}` +
        `\nCommandez maintenant sur EataLyft! 🚀`
      );

    default:
      return `Notification EataLyft`;
  }
}

/* ── Core API caller ────────────────────────────────────────────────────────── */

export function isMetaConfigured(): boolean {
  return Boolean(TOKEN() && PHONE_ID());
}

async function metaPost<T = unknown>(payload: Record<string, unknown>): Promise<T> {
  if (!isMetaConfigured()) {
    throw new Error('Meta WhatsApp not configured: missing WHATSAPP_TOKEN or PHONE_NUMBER_ID');
  }
  const url = `${GRAPH_URL}/${encodeURIComponent(PHONE_ID())}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKEN()}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Meta API ${res.status}: ${txt.slice(0, 300)}`);
  }
  return res.json() as Promise<T>;
}

function extractId(json: any): string | undefined {
  return json?.messages?.[0]?.id;
}

/* ── Public API ─────────────────────────────────────────────────────────────── */

/**
 * Send a plain-text WhatsApp message to a phone number.
 * Phone must be in Cameroon format: 237XXXXXXXXX (no leading +).
 */
export async function sendText(
  phone: string,
  message: string,
): Promise<MetaSendResult> {
  if (!phone || !message) {
    return { success: false, provider: 'meta', error: 'phone and message are required' };
  }
  try {
    const json = await metaPost({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phone,
      type: 'text',
      text: { preview_url: false, body: message },
    });
    return { success: true, provider: 'meta', messageId: extractId(json) };
  } catch (err) {
    return { success: false, provider: 'meta', error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Send an audio message via Meta Cloud API.
 */
export async function sendAudio(
  phone: string,
  audio: { link: string } | { id: string },
): Promise<MetaSendResult> {
  if (!phone) return { success: false, provider: 'meta', error: 'phone is required' };
  try {
    const json = await metaPost({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phone,
      type: 'audio',
      audio,
    });
    return { success: true, provider: 'meta', messageId: extractId(json) };
  } catch (err) {
    return { success: false, provider: 'meta', error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Send a Meta-approved HSM template message.
 * Use for messages outside the 24-hour customer-care window.
 */
export async function sendMetaTemplate(
  phone: string,
  templateName: string,
  languageCode = 'fr',
  components: unknown[] = [],
): Promise<MetaSendResult> {
  try {
    const json = await metaPost({
      messaging_product: 'whatsapp',
      to: phone,
      type: 'template',
      template: { name: templateName, language: { code: languageCode }, components },
    });
    return { success: true, provider: 'meta', messageId: extractId(json) };
  } catch (err) {
    return { success: false, provider: 'meta', error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Build a localised Cameroon French message from a named template and send it.
 * The phone number is taken from user.phone.
 */
export async function sendLocalisedNotification(
  user: NotificationUser,
  template: WaTemplate,
  params: Record<string, string | number>,
): Promise<MetaSendResult> {
  if (!user.phone) {
    return { success: false, provider: 'meta', error: 'user has no phone number' };
  }
  const body = buildTemplateMessage(template, params);
  return sendText(user.phone, body);
}

/**
 * Backward-compat alias for existing callers that imported sendNotificationWhatsApp from waha.ts.
 */
export async function sendNotificationWhatsApp(
  user: NotificationUser,
  template: WaTemplate,
  params: Record<string, string | number>,
): Promise<MetaSendResult> {
  return sendLocalisedNotification(user, template, params);
}

/**
 * Lightweight check: calls GET /{PHONE_ID} to see if the token + phone ID are valid.
 * Returns { ok, phoneNumber, displayPhoneNumber } or { ok: false, error }.
 */
export async function checkMetaStatus(): Promise<{
  ok: boolean;
  configured: boolean;
  phoneNumber?: string;
  displayPhoneNumber?: string;
  qualityRating?: string;
  error?: string;
}> {
  if (!isMetaConfigured()) {
    return { ok: false, configured: false, error: 'WHATSAPP_TOKEN or PHONE_NUMBER_ID not set' };
  }
  try {
    const url = `${GRAPH_URL}/${encodeURIComponent(PHONE_ID())}?fields=display_phone_number,verified_name,quality_rating`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${TOKEN()}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, configured: true, error: `Meta API ${res.status}: ${txt.slice(0, 200)}` };
    }
    const j = await res.json().catch(() => ({}));
    return {
      ok: true,
      configured: true,
      phoneNumber: j.id,
      displayPhoneNumber: j.display_phone_number ?? j.verified_name,
      qualityRating: j.quality_rating,
    };
  } catch (err) {
    return { ok: false, configured: true, error: err instanceof Error ? err.message : String(err) };
  }
}

/* ── Backward-compat: wahaClient alias ─────────────────────────────────────── */
export async function wahaClient(
  phone: string,
  message: string,
): Promise<MetaSendResult> {
  return sendText(phone, message);
}
