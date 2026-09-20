/**
 * EataLyft KYC — Shared types + status machine (Phase 1).
 *
 * Raw provider strings NEVER leak into the app: every adapter maps to
 * KycInternalStatus via mapProviderStatus() (case-normalized, because the
 * API surfaces both "Approved" and "APPROVED" spellings in different contexts).
 */

export type KycInternalStatus =
  | 'NOT_STARTED'
  | 'PENDING'
  | 'IN_REVIEW'
  | 'VERIFIED'
  | 'REJECTED'
  | 'EXPIRED';

export const KYC_TERMINAL: KycInternalStatus[] = ['VERIFIED', 'REJECTED', 'EXPIRED'];

/**
 * Single mapping function for Didit session statuses (exact docs strings:
 * "Not Started", "In Progress", "Approved", "Declined", "In Review",
 * "Awaiting User", "Resubmitted", "Abandoned", "Expired", "Kyc Expired").
 */
export function mapProviderStatus(raw: unknown): KycInternalStatus {
  const s = String(raw ?? '').trim().toLowerCase().replace(/[\s_]+/g, ' ');
  switch (s) {
    case 'approved':
      return 'VERIFIED';
    case 'declined':
      return 'REJECTED';
    case 'in review':
      return 'IN_REVIEW';
    case 'abandoned':
    case 'expired':
    case 'kyc expired':
    case 'kyc_expired':
      return 'EXPIRED';
    case 'resubmitted':
    case 'not started':
    case 'in progress':
    case 'awaiting user':
    default:
      return 'PENDING';
  }
}

/** Downgrade guard: VERIFIED may only fall to an explicit terminal loss. */
export function mayTransition(from: KycInternalStatus, to: KycInternalStatus): boolean {
  if (from === to) return true;
  if (from === 'VERIFIED') return to === 'REJECTED' || to === 'EXPIRED';
  return true;
}

export type KycEnvironment = 'sandbox' | 'production';

export interface KycCreateSessionInput {
  workflowId: string;
  vendorData: string; // our internal user id
  callback?: string;
  metadata?: Record<string, unknown>;
  sandboxScenario?: string;
}

export interface KycSessionInfo {
  providerSessionId: string;
  url: string;
  providerStatus: string;
}

export interface KycCheckFlags {
  livenessPass: boolean | null;
  faceMatchPass: boolean | null;
  ipCheckPass: boolean | null;
  amlPass: boolean | null;
  addressPass: boolean | null;
}

export interface KycDecision extends KycCheckFlags {
  providerStatus: string;
  internalStatus: KycInternalStatus;
  documentType: string | null;
  issuingCountry: string | null;
  /** PII — encrypted at rest, only when a business rule needs it. */
  fullName: string | null;
  dob: string | null;
  rejectReasonCode: string | null;
}

export interface KycWebhookEnvelope {
  eventId: string;
  sessionId: string;
  status: string;
  webhookType: string;
  timestamp: number;
  environment: KycEnvironment;
  workflowId: string | null;
  vendorData: string | null;
  sandboxScenario: string | null;
  hasDecision: boolean;
  raw: Record<string, unknown>;
}

/** Provider seam — mirrors src/lib/payments/providers/registry.ts. */
export interface KycProvider {
  id: string;
  label: string;
  createSession: (apiKey: string, input: KycCreateSessionInput) => Promise<KycSessionInfo>;
  getDecision: (apiKey: string, sessionId: string) => Promise<KycDecision>;
  parseWebhook: (body: unknown) => KycWebhookEnvelope;
  verifySignature: (rawBody: string, headers: Record<string, string | null>, secret: string) => { valid: boolean; method: 'v2' | 'raw' | 'simple' | null };
  mapStatus: (raw: unknown) => KycInternalStatus;
}

export const KYC_TIERS = {
  0: { label: 'Unverified', requiresVerification: false },
  1: { label: 'Identity verified', requiresVerification: true },
  2: { label: 'Enhanced', requiresVerification: true },
} as const;
