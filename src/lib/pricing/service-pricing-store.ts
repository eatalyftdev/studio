import { getAdminFirestore } from '@/lib/firebase-admin';
import { dbExecute } from '@/lib/db/mysql';
import {
  DEFAULT_SERVICE_PRICING_POLICY,
  mergeServicePricingPolicy,
  validateServicePricingPolicy,
  type ServicePricingPolicy,
} from './service-pricing';

const PRICING_DOC = 'platform_config/pricing';

function toPolicy(data: any): Partial<ServicePricingPolicy> {
  if (!data) return {};
  return {
    version: data.version ?? DEFAULT_SERVICE_PRICING_POLICY.version,
    platformFeePercent: data.platformFeePercent ?? DEFAULT_SERVICE_PRICING_POLICY.platformFeePercent,
    boxoMarkupPercent: data.boxoMarkupPercent ?? DEFAULT_SERVICE_PRICING_POLICY.boxoMarkupPercent,
    boxoCombinedFeeMinPercent: data.boxoCombinedFeeMinPercent ?? DEFAULT_SERVICE_PRICING_POLICY.boxoCombinedFeeMinPercent,
    boxoCombinedFeeMaxPercent: data.boxoCombinedFeeMaxPercent ?? DEFAULT_SERVICE_PRICING_POLICY.boxoCombinedFeeMaxPercent,
    partnerCommissionPercent: data.partnerCommissionPercent ?? DEFAULT_SERVICE_PRICING_POLICY.partnerCommissionPercent,
    busBookingFeeMinor: data.busBookingFeeMinor ?? DEFAULT_SERVICE_PRICING_POLICY.busBookingFeeMinor,
    withdrawalFeeMinor: data.withdrawalFeeMinor ?? DEFAULT_SERVICE_PRICING_POLICY.withdrawalFeeMinor,
  };
}

export async function loadServicePricingPolicy(): Promise<ServicePricingPolicy> {
  // 1. Firestore first (authoritative).
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.doc(PRICING_DOC).get();
      if (snap.exists) {
        const policy = mergeServicePricingPolicy(toPolicy(snap.data()));
        validateServicePricingPolicy(policy);
        return policy;
      }
    }
  } catch {
    // fall through to defaults
  }

  // 2. Fall back to canonical defaults.
  return { ...DEFAULT_SERVICE_PRICING_POLICY };
}

export async function saveServicePricingPolicy(
  input: ServicePricingPolicy,
  actor: string,
): Promise<ServicePricingPolicy> {
  const policy = mergeServicePricingPolicy(input);
  validateServicePricingPolicy(policy);
  const current = await loadServicePricingPolicy();
  policy.version = Math.max(policy.version, current.version + 1);

  // 1. Firestore write (authoritative).
  try {
    const db = getAdminFirestore();
    if (db) {
      await db.doc(PRICING_DOC).set(
        {
          ...policy,
          updatedBy: actor,
          updatedAt: new Date(),
        },
        { merge: true },
      );
    } else {
      throw new Error('FIRESTORE_UNAVAILABLE');
    }
  } catch (err) {
    console.warn('[pricing] Firestore write failed:', (err as Error)?.message);
    throw err;
  }

  // 2. Non-blocking MariaDB mirror (best-effort, never fails the request).
  void dbExecute(
    `INSERT INTO service_pricing_policies (id,version,policy_json,updated_by)
     VALUES (1,?,?,?)
     ON DUPLICATE KEY UPDATE
       version=VALUES(version),
       policy_json=VALUES(policy_json),
       updated_by=VALUES(updated_by),
       updated_at=UTC_TIMESTAMP(3)`,
    [policy.version, JSON.stringify(policy), actor],
  ).catch(() => {
    // mirror failure is non-fatal
  });

  return policy;
}
