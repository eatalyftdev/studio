/**
 * Realtor contact links — pure helpers (Phase 4, tested).
 * E.164 only; WhatsApp wa.me deep link with prefilled listing context.
 */

/** Normalize to E.164 (+digits, 8–15 digits) or null. */
export function toE164(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length < 8 || digits.length > 15) return null;
  return `+${digits}`;
}

/** Mask for pre-reveal display (+237 6•• •• •• 12). */
export function maskPhone(e164: string): string {
  const digits = e164.replace('+', '');
  if (digits.length < 6) return '•••';
  return `+${digits.slice(0, 3)} ${digits.slice(3, 4)}•• •• •• ${digits.slice(-2)}`;
}

export function buildWhatsAppUrl(phoneE164: string, listingTitle: string, listingId: string): string {
  const digits = phoneE164.replace('+', '');
  const text = encodeURIComponent(`Hello, I'm interested in "${listingTitle}" (EataLyft Realty ${listingId.slice(0, 8)}).`);
  return `https://wa.me/${digits}?text=${text}`;
}

export function buildCallUrl(phoneE164: string): string {
  return `tel:${phoneE164}`;
}
