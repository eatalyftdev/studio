/**
 * Meta error classification (pure, unit-tested).
 * Numeric codes rotate by API version — match on status + message patterns.
 */
export type MetaErrorClass =
  | 'RATE_LIMITED'
  | 'TEMPLATE_PAUSED'
  | 'NOT_ON_WHATSAPP'
  | 'QUOTA'
  | 'TRANSIENT'
  | 'FATAL';

export function classifyMetaError(status: number, message: string): MetaErrorClass {
  const m = `${message} `.toLowerCase();
  if (status === 429 || m.includes('rate limit') || m.includes('too many') || m.includes('131056')) return 'RATE_LIMITED';
  if (m.includes('paused') || m.includes('template') && m.includes('not approved')) return 'TEMPLATE_PAUSED';
  if (m.includes('not a whatsapp') || m.includes('not on whatsapp') || m.includes('invalid phone') || m.includes('131030') || m.includes('131031')) return 'NOT_ON_WHATSAPP';
  if (m.includes('quota') || m.includes('spend') || m.includes('billing') || m.includes('balance')) return 'QUOTA';
  if (status >= 500 || m.includes('timeout') || m.includes('network') || m.includes('temporar')) return 'TRANSIENT';
  return 'FATAL';
}
