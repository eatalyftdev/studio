/**
 * KYC structured logging (server-only).
 *
 * Every entry carries route, step, error class, upstream HTTP status and a
 * reference id — PII-free by construction (uids are internal Firebase ids,
 * never names, documents, or payload contents). Clients receive the code +
 * reference id only.
 */
import { logger } from '@/lib/server-logger';

/** Opaque support reference, e.g. KYC-LX4Q9Z-8F2K. */
export function kycRef(): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-6);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `KYC-${ts}-${rand}`;
}

export interface KycLogFields {
  route: string;
  step: string;
  errorClass?: string;
  code?: string;
  upstreamStatus?: number | null;
  referenceId?: string;
  extra?: Record<string, unknown>;
}

function scrub(extra: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!extra) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(extra)) {
    if (/name|email|phone|document|dob|image|selfie|biometric|payload/i.test(k)) continue;
    out[k] = typeof v === 'string' ? v.slice(0, 200) : v;
  }
  return out;
}

export function kycLogError(fields: KycLogFields): string {
  const referenceId = fields.referenceId ?? kycRef();
  logger.error('[kyc] failure', {
    route: fields.route,
    userId: undefined,
    extra: {
      step: fields.step,
      errorClass: fields.errorClass ?? 'Error',
      code: fields.code ?? 'UNKNOWN',
      upstreamStatus: fields.upstreamStatus ?? null,
      referenceId,
      ...scrub(fields.extra),
    },
  });
  return referenceId;
}

export function kycLogWarn(route: string, step: string, extra?: Record<string, unknown>): void {
  logger.warn('[kyc] degraded', { route, userId: undefined, extra: { step, ...scrub(extra) } });
}
