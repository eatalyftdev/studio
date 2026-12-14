import type { RowDataPacket } from 'mysql2/promise';
import { dbExecute, dbQuery } from '@/lib/db/mysql';
import {
  DEFAULT_SERVICE_PRICING_POLICY,
  mergeServicePricingPolicy,
  validateServicePricingPolicy,
  type ServicePricingPolicy,
} from './service-pricing';

type PricingRow = RowDataPacket & {
  version: number | string;
  policy_json: string | ServicePricingPolicy;
};

function decodePolicy(value: string | ServicePricingPolicy): Partial<ServicePricingPolicy> {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as Partial<ServicePricingPolicy>;
  } catch {
    throw new Error('PRICING_POLICY_DATA_CORRUPT');
  }
}

export async function loadServicePricingPolicy(): Promise<ServicePricingPolicy> {
  const rows = await dbQuery<PricingRow[]>(
    'SELECT version,policy_json FROM service_pricing_policies WHERE id=1 LIMIT 1',
  );
  if (!rows.length) return { ...DEFAULT_SERVICE_PRICING_POLICY };
  const policy = mergeServicePricingPolicy({
    ...decodePolicy(rows[0].policy_json),
    version: Number(rows[0].version),
  });
  validateServicePricingPolicy(policy);
  return policy;
}

export async function saveServicePricingPolicy(
  input: ServicePricingPolicy,
  actor: string,
): Promise<ServicePricingPolicy> {
  const policy = mergeServicePricingPolicy(input);
  validateServicePricingPolicy(policy);
  const current = await loadServicePricingPolicy();
  policy.version = Math.max(policy.version, current.version + 1);
  await dbExecute(
    `INSERT INTO service_pricing_policies (id,version,policy_json,updated_by)
     VALUES (1,?,?,?)
     ON DUPLICATE KEY UPDATE
       version=VALUES(version),
       policy_json=VALUES(policy_json),
       updated_by=VALUES(updated_by),
       updated_at=UTC_TIMESTAMP(3)`,
    [policy.version, JSON.stringify(policy), actor],
  );
  return policy;
}
