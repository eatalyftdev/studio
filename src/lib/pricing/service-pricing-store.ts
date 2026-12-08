import { getAdminFirestore } from '@/lib/firebase-admin';
import {
  DEFAULT_SERVICE_PRICING_POLICY,
  mergeServicePricingPolicy,
  validateServicePricingPolicy,
  type ServicePricingPolicy,
} from './service-pricing';

const SETTINGS_DOC = 'system/settings/pricing/config';

export async function loadServicePricingPolicy(): Promise<ServicePricingPolicy> {
  const db = getAdminFirestore();
  if (!db) return DEFAULT_SERVICE_PRICING_POLICY;
  const snapshot = await db.doc(SETTINGS_DOC).get();
  if (!snapshot.exists) return DEFAULT_SERVICE_PRICING_POLICY;
  const policy = mergeServicePricingPolicy(snapshot.data() as Partial<ServicePricingPolicy>);
  validateServicePricingPolicy(policy);
  return policy;
}

export async function saveServicePricingPolicy(
  input: ServicePricingPolicy,
  actor: string,
): Promise<ServicePricingPolicy> {
  const policy = mergeServicePricingPolicy(input);
  validateServicePricingPolicy(policy);
  const db = getAdminFirestore();
  if (!db) throw new Error('FIRESTORE_UNAVAILABLE');
  await db.doc(SETTINGS_DOC).set({
    ...policy,
    updatedAt: new Date().toISOString(),
    updatedBy: actor,
  }, { merge: true });
  return policy;
}
