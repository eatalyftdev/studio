/**
 * mobile/shared/kyc.ts — verification API wrappers (Phase 2).
 * Hosted session opens in-app (expo-web-browser); return via deep link;
 * status polled here. Raw provider statuses never surface in UI.
 */
import { api, ApiError } from './api';

export type KycStatus = 'NOT_STARTED' | 'PENDING' | 'IN_REVIEW' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';

export interface KycState {
  status: KycStatus;
  tier: number;
  attempts: number;
  verifiedAt: string | null;
  rejectedReasonCode: string | null;
  currentSession: { providerSessionId: string; providerStatus: string | null; tierTarget: number } | null;
}

export async function kycStatus(): Promise<KycState> {
  return api.get<KycState>('/api/kyc/status');
}

export async function kycStart(tier: 1 | 2 = 1, callback?: string): Promise<{ alreadyVerified: boolean; url: string | null }> {
  try {
    return await api.post('/api/kyc/start', { tier, ...(callback ? { callback } : {}) });
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(undefined, 'Could not start verification.', 0);
  }
}

export async function kycRetry(tier: 1 | 2 = 1, callback?: string): Promise<{ alreadyVerified: boolean; url: string | null }> {
  try {
    return await api.post('/api/kyc/retry', { tier, ...(callback ? { callback } : {}) });
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(undefined, 'Could not retry verification.', 0);
  }
}

/** Poll until terminal (or attempts run out). Returns the final state. */
export async function pollKycTerminal(maxTries = 24, intervalMs = 5000): Promise<KycState> {
  let last: KycState = await kycStatus();
  for (let i = 0; i < maxTries; i++) {
    if (last.status === 'VERIFIED' || last.status === 'REJECTED' || last.status === 'EXPIRED') return last;
    await new Promise((r) => setTimeout(r, intervalMs));
    try {
      last = await kycStatus();
    } catch {
      // transient — keep polling
    }
  }
  return last;
}

export { ApiError };
