/**
 * Cameroon mobile-money operator detection (D3). Table-driven, 3-digit
 * ranges first, 2-digit fallback. Verified against:
 *  - ITU National Numbering Plan filings (ART/ART Cameroon PNN: MTN
 *    67x + 650–654; Orange 69x; Nexttel 66x; Camtel 24/62),
 *  - numlookupapi.com/mobile-prefixes/cameroon (2026-10-03): MTN
 *    650–654/67/680–683; Orange 64/655–659/686–689/69; Nexttel 66/684–685;
 *    Camtel 24/62,
 *  - Notch Pay sandbox prefixes (developer.notchpay.co/get-started/testing):
 *    +23767 → cm.mtn, +23769 → cm.orange, +23768 → eumm (EU Mobile),
 *    +23766 → cm.yoomee.
 *
 * Deliberate unknowns (never hard-fail — manual override stays open and the
 * provider response is final): 68x (no ART allocation found; Notch sandbox
 * treats it as EU Mobile), 66x/684/685 (Nexttel — no MoMo channel here),
 * 24/62 (Camtel fixed), anything else.
 */
export type MomoOperator = 'MTN' | 'ORANGE';

interface PrefixRule {
  prefix: string;
  operator: MomoOperator;
}

const RULES: PrefixRule[] = [
  // 3-digit ranges (checked first).
  { prefix: '650', operator: 'MTN' },
  { prefix: '651', operator: 'MTN' },
  { prefix: '652', operator: 'MTN' },
  { prefix: '653', operator: 'MTN' },
  { prefix: '654', operator: 'MTN' },
  { prefix: '655', operator: 'ORANGE' },
  { prefix: '656', operator: 'ORANGE' },
  { prefix: '657', operator: 'ORANGE' },
  { prefix: '658', operator: 'ORANGE' },
  { prefix: '659', operator: 'ORANGE' },
  { prefix: '680', operator: 'MTN' },
  { prefix: '681', operator: 'MTN' },
  { prefix: '682', operator: 'MTN' },
  { prefix: '683', operator: 'MTN' },
  { prefix: '686', operator: 'ORANGE' },
  { prefix: '687', operator: 'ORANGE' },
  { prefix: '688', operator: 'ORANGE' },
  { prefix: '689', operator: 'ORANGE' },
  // 2-digit fallback.
  { prefix: '67', operator: 'MTN' },
  { prefix: '64', operator: 'ORANGE' },
  { prefix: '69', operator: 'ORANGE' },
];

/** Longest-prefix match on national digits (9 digits starting with 6). */
export function detectMomoOperator(nationalDigits: string): MomoOperator | null {
  const d = String(nationalDigits || '').replace(/\D/g, '');
  if (d.length < 3) return null;
  const three = RULES.find((r) => r.prefix.length === 3 && d.startsWith(r.prefix));
  if (three) return three.operator;
  const two = RULES.find((r) => r.prefix.length === 2 && d.startsWith(r.prefix));
  return two ? two.operator : null;
}
