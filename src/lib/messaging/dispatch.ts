import { sendReawapMessage, isReawapConfigured } from './reawap';
import { sendSmsPro, isSmsProConfigured } from './smspro';

export interface UnifiedDispatchParams {
  to: string;
  message: string;
  mediaUrl?: string;
  filename?: string;
  channel?: 'auto' | 'whatsapp' | 'sms' | 'both';
  campaignId?: string;
}

export interface UnifiedDispatchResult {
  ok: boolean;
  whatsappId: string | null;
  smsId: string | null;
  errors: string[];
}

/**
 * Dispatches transactional notifications, bus/event tickets, or campaign messages
 * across Reawap (WhatsApp) and SMSPro (SMS) with automatic failover.
 */
export async function sendUnifiedMessage(params: UnifiedDispatchParams): Promise<UnifiedDispatchResult> {
  const mode = params.channel ?? 'auto';
  const errors: string[] = [];
  let whatsappId: string | null = null;
  let smsId: string | null = null;

  if (mode === 'whatsapp' || mode === 'both' || mode === 'auto') {
    if (isReawapConfigured()) {
      const wa = await sendReawapMessage({
        to: params.to,
        text: params.message,
        mediaUrl: params.mediaUrl,
        filename: params.filename,
      });
      if (wa.ok) {
        whatsappId = wa.messageId;
      } else if (wa.error) {
        errors.push(`Reawap: ${wa.error}`);
      }
    } else if (mode === 'whatsapp') {
      errors.push('Reawap is not configured.');
    }
  }

  const needsSms =
    mode === 'sms' ||
    mode === 'both' ||
    (mode === 'auto' && !whatsappId);

  if (needsSms) {
    if (isSmsProConfigured()) {
      const sms = await sendSmsPro({
        to: params.to,
        message: params.message,
        campaignId: params.campaignId,
      });
      if (sms.ok) {
        smsId = sms.messageId;
      } else if (sms.error) {
        errors.push(`SMSPro: ${sms.error}`);
      }
    } else if (mode === 'sms') {
      errors.push('SMSPro is not configured.');
    }
  }

  return {
    ok: Boolean(whatsappId || smsId),
    whatsappId,
    smsId,
    errors,
  };
}

export async function sendTicketDispatch(args: {
  to: string;
  passengerName: string;
  ticketCode: string;
  routeLabel: string;
  departureTime: string;
  seatLabel: string;
  ticketPdfOrQrUrl?: string;
}): Promise<UnifiedDispatchResult> {
  const msg =
    `EataLyft Ticket Confirmed (${args.ticketCode})\n` +
    `Passenger: ${args.passengerName}\n` +
    `Route: ${args.routeLabel}\n` +
    `Departure: ${args.departureTime} | Seat: ${args.seatLabel}\n` +
    `Show this code at boarding.`;

  return sendUnifiedMessage({
    to: args.to,
    message: msg,
    mediaUrl: args.ticketPdfOrQrUrl,
    filename: `EataLyft-Ticket-${args.ticketCode}.pdf`,
    channel: 'both',
  });
}