/**
 * @fileOverview Boxo adapter — canonical types (official contracts from
 * https://boxo.mintlify.app). No invented fields: every shape below is taken
 * verbatim from the Boxo Payment Bridge, Identity, and Webhook docs.
 */

// ── Identity / Connect (§9) ────────────────────────────────────────────────

/** Body of `POST /api/v1/connect/` — host app already knows the user.
 * Contract follows Boxo Host Apps → Boxo Connect Direct (v2).
 */
export interface BoxoConnectRequest {
  /** Host-app client id issued by Boxo. */
  client_id: string;
  /** Mini-app app id registered in the Boxo Showroom. */
  app_id: string;
  /** Minimal verified user data; reference is the stable host-app user id. */
  user_data: BoxoHostUserData;
}

export interface BoxoHostUserData {
  reference: string;
  email?: string;
  phone?: string;
  first_name?: string;
  last_name?: string;
  custom_attributes?: Record<string, unknown>;
}

export interface BoxoConnectResponse {
  /** Miniapp-scoped access token returned by Boxo. */
  token: string;
  /** Refresh token returned by Boxo for session renewal. */
  refresh_token: string;
}

// ── Payment bridge (§5 / §11–§13) ──────────────────────────────────────────
// Host-app endpoints are documented at
// https://boxo.mintlify.app/host-apps/BoxoPayments. The platform POSTs the
// host "Create order payment URL" and "Get order payment status URL".

export type BoxoPaymentStatus = 'in_process' | 'paid' | 'cancelled' | 'failed' | 'expired' | 'fulfilled' | 'refunded';

export interface BoxoOrderItem {
  product_name?: string;
  product_variant_name?: string;
  product_sku?: string;
  product_image_url?: string;
  quantity?: number;
  price?: string | number;
  discount?: string | number;
}

export interface BoxoOrderShippingAddress {
  address1?: string;
  address2?: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  region_name?: string;
  region_code?: string;
  province_name?: string;
  province_code?: string;
  city?: string;
  country?: string;
  postal_code?: string;
  latitude?: string | number;
  longitude?: string | number;
}

/** OrderDetails — Boxo → host create-order-payment body (`order`). */
export interface BoxoOrderDetails {
  amount: string | number;
  currency: string;
  subtotal_amount?: string | number;
  shipping_amount?: string | number;
  discount_amount?: string | number;
  tax_title?: string;
  tax_amount?: string | number;
  taxes_included?: boolean;
  wholesale_total?: string | number;
  wholesale_total_currency?: string;
  note?: string;
  miniapp_order_id?: string;
  hostapp_user_id?: string;
  items?: BoxoOrderItem[];
  shipping_address?: BoxoOrderShippingAddress;
  custom_attributes?: Record<string, unknown>;
}

/** Body of the host `create-order-payment` endpoint (platform → host). */
export interface BoxoHostCreateOrderPaymentRequest {
  app_id: string;
  order: BoxoOrderDetails;
}

export interface BoxoHostCreateOrderPaymentResponse {
  /** Present on success; omitted when `error_code` is set. */
  order_payment_id?: string;
  custom_attributes?: Record<string, unknown>;
  error_code?: string;
}

/** Body of the host `get-order-payment-status` endpoint (platform → host). */
export interface BoxoHostPaymentStatusRequest {
  app_id: string;
  client_id: string;
  order_payment_id: string;
}

export interface BoxoHostPaymentStatusResponse {
  app_id?: string;
  client_id?: string;
  order_payment_id?: string;
  payment_status?: BoxoPaymentStatus;
  payment_fail_reason?: string | null;
  custom_attributes?: Record<string, unknown>;
  error_code?: string;
}

/** Host→platform: tell Boxo an order is settled. */
export interface BoxoCompleteOrderRequest {
  app_id: string;
  client_id: string;
  order_payment_id: string;
  payment_status: BoxoPaymentStatus;
  payment_fail_reason?: string | null;
  custom_attributes?: Record<string, unknown>;
}

export interface BoxoCompleteOrderResponse {
  code: string;            // "SUCCESS" expected
  error_code?: string | null;
  error_message?: string | null;
}

// ── miniapp payment webhook (platform→miniapp, delivered to host as relay) ─
export interface BoxoMiniappPaymentWebhook {
  miniapp_order_id: string;
  hostapp_order_payment_id: string;
  hostapp_client_id: string;
  payment_status: BoxoPaymentStatus;
  payment_fail_reason?: string | null;
  custom_attributes?: Record<string, unknown>;
}

// ── Event bridge (§4 / §11–§13) ──────────────────────────────────────────
export type BoxoEventSender = 'hostapp' | 'miniapp';
export type BoxoEventType = 'payment_event' | 'custom_event' | 'miniapp_lifecycle';

export interface BoxoEvent {
  appId: string;
  requestId: number;
  type: string;
  errorType?: string;
  payload?: Record<string, unknown>;
}

export interface BoxoPaymentEvent extends BoxoEvent {
  appId: string;
  orderPaymentId: string;
  miniappOrderId: string;
  amount: number;
  currency: string;
  status: BoxoPaymentStatus;
  hostappOrderId?: string;
  extraParams?: Record<string, unknown>;
}

export type BoxoLifecycle = 'onLaunch' | 'onResume' | 'onPause' | 'onClose' | 'onError' | 'onInteraction' | 'onAuth';
export interface BoxoLifecycleEvent {
  appId: string;
  lifecycle: BoxoLifecycle;
  error?: string;
}
