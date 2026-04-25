/**
 * @fileOverview EataLyft Horizon — WAHA WhatsApp Gateway Client
 *
 * Provides typed helpers for:
 *  - Sending single/bulk WhatsApp messages via self-hosted WAHA microservice
 *  - Checking if a phone number has WhatsApp
 *  - Building localised Cameroonian template messages
 *  - Dispatching typed notification events to a user over WhatsApp
 *
 * All requests are HMAC-SHA256 signed using WAHA_GATEWAY_SECRET.
 * Cameroon phone format: 237XXXXXXXXX
 */

import { createHmac } from 'crypto';

/* ── Types ──────────────────────────────────────────────────────────────────── */

export type WahaTemplate =
  | 'orderConfirmed'
  | 'rideAccepted'
  | 'busTicketBooked'
  | 'otpCode'
  | 'driverJobAlert'
  | 'tripStatusUpdate'
  | 'walletCredited'
  | 'orderDelivered'
  | 'orderCancelled'
  | 'rideCompleted'
  | 'rideCancelled'
  | 'busTicketCancelled'
  | 'walletDebited';

export interface WahaUser {
  id: string;
  phone?: string;
}

export interface WahaSendResult {
  success: boolean;
  messageId?: string;
  provider: 'waha';
  error?: string;
}

export interface WhatsAppCheckResult {
  hasWhatsApp: boolean;
  phone: string;
  cached?: boolean;
}

/* ── Config ─────────────────────────────────────────────────────────────────── */

const GATEWAY_URL  = process.env.WAHA_GATEWAY_URL || 'http://localhost:3005';
const GATEWAY_SECRET = process.env.WAHA_GATEWAY_SECRET || '';

/* ── HMAC Signature ─────────────────────────────────────────────────────────── */

/**
 * Builds the x-waha-signature header value.
 * @param body - Raw JSON body string (use JSON.stringify on the payload)
 * @returns HMAC-SHA256 hex digest
 */
function buildSignature(body: string): string {
  return createHmac('sha256', GATEWAY_SECRET).update(body).digest('hex');
}

/**
 * Performs a signed request to the WAHA gateway.
 * @param path   - Endpoint path e.g. '/send'
 * @param method - HTTP method
 * @param body   - Optional request body (will be JSON.stringify'd)
 * @throws Error on network failure or non-2xx response
 */
async function gatewayRequest<T = unknown>(
  path: string,
  method: 'GET' | 'POST',
  body?: Record<string, unknown>
): Promise<T> {
  const rawBody = JSON.stringify(body ?? {});
  const signature = buildSignature(rawBody);

  const res = await fetch(`${GATEWAY_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-waha-signature': signature,
    },
    body: method === 'POST' ? rawBody : undefined,
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    throw new Error(`WAHA gateway ${method} ${path} failed: HTTP ${res.status}`);
  }

  return res.json() as Promise<T>;
}

/* ── Template Messages ──────────────────────────────────────────────────────── */

type TemplateParams = Record<string, string | number>;

/**
 * Builds a localised Cameroonian French message string for a named template.
 *
 * @param template - Template key
 * @param params   - Dynamic parameters for the template
 * @returns Formatted message string
 */
export function buildTemplateMessage(template: WahaTemplate, params: TemplateParams): string {
  switch (template) {
    case 'orderConfirmed':
      return (
        `✅ *Commande Confirmée!*\n\n` +
        `Votre commande #${params.orderId || ''} a été confirmée avec succès.\n` +
        `💰 Montant: ${params.total || 0} FCFA\n` +
        `⏱ Délai estimé: ${params.eta || '30–45 min'}\n\n` +
        `Merci de choisir EataLyft! 🍔`
      );
    case 'orderDelivered':
      return (
        `🎉 *Commande Livrée!*\n\n` +
        `Votre commande #${params.orderId || ''} a été livrée avec succès.\n` +
        `Bonne dégustation! 🍽️\n\n` +
        `Merci pour votre confiance — EataLyft`
      );
    case 'orderCancelled':
      return (
        `❌ *Commande Annulée*\n\n` +
        `Votre commande #${params.orderId || ''} a été annulée.\n` +
        `Raison: ${params.reason || 'Non spécifiée'}\n\n` +
        `Contactez-nous si vous avez des questions.`
      );
    case 'rideAccepted':
      return (
        `🚕 *Pilote Assigné!*\n\n` +
        `Votre course a été acceptée par ${params.driverName || 'votre pilote'}.\n` +
        `🚗 Véhicule: ${params.plate || 'N/A'}\n` +
        `⏱ ETA: ${params.eta || 'quelques minutes'}\n\n` +
        `Suivez votre course en temps réel sur EataLyft.`
      );
    case 'rideCompleted':
      return (
        `✅ *Course Terminée!*\n\n` +
        `Votre course (Réf: ${params.tripId || ''}) est terminée.\n` +
        `💰 Montant: ${params.amount || 0} FCFA\n\n` +
        `Merci d'avoir voyagé avec EataLyft! 🙏`
      );
    case 'rideCancelled':
      return (
        `❌ *Course Annulée*\n\n` +
        `Votre course (Réf: ${params.tripId || ''}) a été annulée.\n` +
        `Raison: ${params.reason || 'Non spécifiée'}\n\n` +
        `Réservez une nouvelle course à tout moment.`
      );
    case 'busTicketBooked':
      return (
        `🚌 *Billet Réservé!*\n\n` +
        `Votre réservation est confirmée.\n` +
        `📍 Trajet: ${params.route || ''}\n` +
        `📅 Départ: ${params.departure || ''}\n` +
        `💺 Siège(s): ${params.seat || ''}\n` +
        `🎫 Réf: ${params.ref || ''}\n\n` +
        `Bon voyage avec EataLyft Bus! 🌟`
      );
    case 'busTicketCancelled':
      return (
        `❌ *Billet Annulé*\n\n` +
        `Votre billet (Réf: ${params.ref || ''}) a été annulé.\n` +
        `Raison: ${params.reason || 'Non spécifiée'}\n\n` +
        `Contactez le support pour un remboursement.`
      );
    case 'otpCode':
      return (
        `🔐 *Code de Vérification EataLyft*\n\n` +
        `Votre code OTP: *${params.code || ''}*\n\n` +
        `⏱ Valide pendant ${params.minutes || '10'} minutes.\n` +
        `Ne partagez jamais ce code avec personne.`
      );
    case 'driverJobAlert':
      return (
        `📦 *Nouvelle Mission!*\n\n` +
        `Une nouvelle livraison est disponible près de vous.\n` +
        `📍 Enlèvement: ${params.pickupAddress || ''}\n` +
        `📏 Distance: ${params.distance || ''}km\n` +
        `💰 Récompense: ${params.reward || 0} FCFA\n\n` +
        `Acceptez vite avant qu'un autre agent la prenne! ⚡`
      );
    case 'tripStatusUpdate':
      return (
        `🚌 *Mise à jour de votre Voyage*\n\n` +
        `Statut: *${params.status || ''}*\n` +
        `${params.detail ? `Détail: ${params.detail}\n` : ''}` +
        `\nMerci de voyager avec EataLyft Bus.`
      );
    case 'walletCredited':
      return (
        `💰 *Portefeuille Crédité!*\n\n` +
        `Votre EataPay a été crédité de ${params.amount || 0} FCFA.\n` +
        `💳 Nouveau solde: ${params.newBalance || 0} FCFA\n` +
        `🔖 Réf: ${params.ref || ''}\n\n` +
        `Merci d'utiliser EataPay!`
      );
    case 'walletDebited':
      return (
        `💸 *Débit EataPay*\n\n` +
        `Un débit de ${params.amount || 0} FCFA a été effectué.\n` +
        `💳 Nouveau solde: ${params.newBalance || 0} FCFA\n` +
        `🔖 Réf: ${params.ref || ''}\n\n` +
        `Si vous n'êtes pas à l'origine de cette opération, contactez le support.`
      );
    default:
      return `Notification EataLyft`;
  }
}

/* ── Core Send Functions ─────────────────────────────────────────────────────── */

/**
 * Sends a single WhatsApp message to a phone number.
 *
 * @param phone    - Cameroonian phone number (237XXXXXXXXX)
 * @param message  - Message body text
 * @param type     - Optional message type (default: 'text')
 * @param metadata - Optional metadata attached to the log
 * @returns WahaSendResult
 * @throws Never — errors are caught and returned in the result
 * @security Requires WAHA_GATEWAY_SECRET env var for HMAC signing
 */
export async function wahaClient(
  phone: string,
  message: string,
  type = 'text',
  metadata?: Record<string, unknown>
): Promise<WahaSendResult> {
  if (!phone || !message) {
    return { success: false, provider: 'waha', error: 'phone and message are required' };
  }

  try {
    const result = await gatewayRequest<{ messageId?: string; success?: boolean }>(
      '/send',
      'POST',
      { phone, message, type, metadata: metadata ?? {} }
    );
    return { success: true, provider: 'waha', messageId: result.messageId };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, provider: 'waha', error: msg };
  }
}

/**
 * Checks whether a Cameroonian phone number is registered on WhatsApp.
 *
 * @param phone - Phone number in 237XXXXXXXXX format
 * @returns WhatsAppCheckResult
 * @security Requires WAHA_GATEWAY_SECRET for HMAC signing
 */
export async function checkWhatsApp(phone: string): Promise<WhatsAppCheckResult> {
  try {
    const result = await gatewayRequest<{ hasWhatsApp?: boolean; cached?: boolean }>(
      `/check/${encodeURIComponent(phone)}`,
      'GET'
    );
    return {
      hasWhatsApp: result.hasWhatsApp ?? false,
      phone,
      cached: result.cached ?? false,
    };
  } catch {
    return { hasWhatsApp: false, phone };
  }
}

/**
 * Sends a templated WhatsApp notification to a user.
 *
 * @param user     - User object with at least { id, phone }
 * @param template - Template key from WahaTemplate
 * @param params   - Dynamic parameters for the template
 * @returns WahaSendResult
 * @throws Never — errors are caught and returned in the result
 * @security Requires WAHA_GATEWAY_SECRET env var
 */
export async function sendNotificationWhatsApp(
  user: WahaUser,
  template: WahaTemplate,
  params: TemplateParams
): Promise<WahaSendResult> {
  if (!user.phone) {
    return { success: false, provider: 'waha', error: 'user has no phone number' };
  }

  const message = buildTemplateMessage(template, params);
  return wahaClient(user.phone, message, 'text', { userId: user.id, template });
}

/**
 * Fetches the current WAHA session status from the gateway.
 *
 * @returns Raw status object from the WAHA gateway
 * @security Requires WAHA_GATEWAY_SECRET
 */
export async function getWahaStatus(): Promise<Record<string, unknown>> {
  try {
    return await gatewayRequest<Record<string, unknown>>('/status', 'GET');
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`WAHA status check failed: ${msg}`);
  }
}

/**
 * Fetches the QR code for WhatsApp pairing (base64 encoded).
 *
 * @returns Object with qr field containing base64 PNG
 * @security Requires WAHA_GATEWAY_SECRET
 */
export async function getWahaQr(): Promise<{ qr: string }> {
  return gatewayRequest<{ qr: string }>('/qr', 'GET');
}
