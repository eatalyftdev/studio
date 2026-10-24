/**
 * @fileOverview Boxo adapter — request validation (Zod).
 *
 * Every inbound Boxo payload is untrusted, even though the caller authenticates:
 * a compromised or buggy platform must not be able to inject NaN amounts,
 * unbounded strings, or unknown enum values. Amounts are re-derived from the
 * host order intent, never trusted from the request.
 */
import { z } from 'zod';

/** Decimal with up to 20 digits and at most 2 decimal places (Boxo limit). */
const decimalAmount = z.union([
  z.number().finite().nonnegative(),
  z.string().trim().regex(/^\d{1,20}(\.\d{1,2})?$/, 'Expected a decimal with up to 2 places'),
]);

const bounded = (max: number) => z.string().trim().min(1).max(max);

export const boxoOrderItemSchema = z.object({
  product_name: bounded(250).optional(),
  product_variant_name: bounded(250).optional(),
  product_sku: bounded(250).optional(),
  product_image_url: bounded(500).optional(),
  quantity: z.number().int().positive().optional(),
  price: decimalAmount.optional(),
  discount: decimalAmount.optional(),
});

export const boxoOrderShippingAddressSchema = z.object({
  address1: bounded(1000).optional(),
  address2: bounded(1000).optional(),
  first_name: bounded(250).optional(),
  last_name: bounded(250).optional(),
  phone: bounded(250).optional(),
  region_name: bounded(100).optional(),
  region_code: bounded(100).optional(),
  province_name: bounded(250).optional(),
  province_code: bounded(250).optional(),
  city: bounded(250).optional(),
  country: bounded(250).optional(),
  postal_code: bounded(250).optional(),
  latitude: decimalAmount.optional(),
  longitude: decimalAmount.optional(),
});

export const boxoOrderDetailsSchema = z.object({
  amount: decimalAmount,
  currency: bounded(20),
  subtotal_amount: decimalAmount.optional(),
  shipping_amount: decimalAmount.optional(),
  discount_amount: decimalAmount.optional(),
  tax_title: bounded(250).optional(),
  tax_amount: decimalAmount.optional(),
  taxes_included: z.boolean().optional(),
  wholesale_total: decimalAmount.optional(),
  wholesale_total_currency: bounded(20).optional(),
  note: z.string().max(2000).optional(),
  miniapp_order_id: bounded(250).optional(),
  hostapp_user_id: bounded(250).optional(),
  items: z.array(boxoOrderItemSchema).max(200).optional(),
  shipping_address: boxoOrderShippingAddressSchema.optional(),
  custom_attributes: z.record(z.unknown()).optional(),
});

export const boxoHostCreateOrderPaymentSchema = z.object({
  app_id: bounded(250),
  order: boxoOrderDetailsSchema,
});

export const boxoHostPaymentStatusSchema = z.object({
  app_id: bounded(250),
  client_id: bounded(250),
  order_payment_id: bounded(250),
});

/**
 * EataLyft miniapp → host order intent. Created before the miniapp asks Boxo
 * to create the payment, so the host has a trusted amount to re-derive from.
 */
export const boxoOrderIntentSchema = z.object({
  kind: bounded(40),
  amount: decimalAmount,
  currency: bounded(20),
  miniappOrderId: bounded(250),
  metadata: z.record(z.unknown()).optional(),
});

export const boxoConfirmSchema = z.object({
  status: z.enum(['paid', 'failed', 'cancelled']),
  failReason: z.string().max(500).optional(),
});

export type BoxoOrderItemInput = z.infer<typeof boxoOrderItemSchema>;
export type BoxoOrderDetailsInput = z.infer<typeof boxoOrderDetailsSchema>;
export type BoxoHostCreateOrderPaymentInput = z.infer<typeof boxoHostCreateOrderPaymentSchema>;
export type BoxoHostPaymentStatusInput = z.infer<typeof boxoHostPaymentStatusSchema>;
export type BoxoOrderIntentInput = z.infer<typeof boxoOrderIntentSchema>;
export type BoxoConfirmInput = z.infer<typeof boxoConfirmSchema>;
