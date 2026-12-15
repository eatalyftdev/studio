/**
 * @fileOverview Boxo adapter — public surface.
 *
 * Server-only barrel. Importing this from a client component would pull in
 * firebase-admin, so the adapter must stay on the server.
 */
export type {
  BoxoCompleteOrderRequest,
  BoxoCompleteOrderResponse,
  BoxoConnectRequest,
  BoxoConnectResponse,
  BoxoHostUserData,
  BoxoHostCreateOrderPaymentRequest,
  BoxoHostCreateOrderPaymentResponse,
  BoxoHostPaymentStatusRequest,
  BoxoHostPaymentStatusResponse,
  BoxoOrderDetails,
  BoxoOrderItem,
  BoxoOrderShippingAddress,
  BoxoPaymentStatus,
} from './boxo.types';
export { BoxoError, BoxoAuthError, BoxoSignatureError, BOXO_NOT_CONFIGURED } from './boxo.errors';
export { loadBoxoConfig, isBoxoConfigured, sharedBoxoMiniappId, BOXO_CATEGORIES } from './boxo.config';
export {
  boxoAppIds,
  isAllowedAppId,
  registryCategories,
  getBoxoRegistry,
  getBoxoAppForCategory,
  DEFAULT_BOXO_MARKUP_PERCENT,
} from './registry';
export type { BoxoRegistryEntry } from './registry';
export {
  routeBillPayment,
  CAMEROON_LOCAL_BILLERS,
  INTERNATIONAL_BILL_FX_LOCK_SECONDS,
} from './bill-routing';
export type { BillRoute, BillRouteInput, BillProvider } from './bill-routing';
export { BoxoPlatformClient, boxoClient } from './boxo.client';
export { parseBoxoAuthorization, timingSafeEqualString, verifyBoxoPlatformAuth } from './boxo.auth';
export {
  boxoHostCreateOrderPaymentSchema,
  boxoHostPaymentStatusSchema,
  boxoOrderIntentSchema,
  boxoConfirmSchema,
} from './boxo.schemas';
export type {
  BoxoOrderIntentInput,
  BoxoConfirmInput,
  BoxoHostCreateOrderPaymentInput,
  BoxoHostPaymentStatusInput,
} from './boxo.schemas';
export {
  MariaDbBoxoOrderStore,
  MemoryBoxoOrderStore,
} from './boxo.order.store';
export type {
  BoxoOrderStore,
  BoxoOrderIntentRecord,
  BoxoOrderPaymentRecord,
  BoxoIntentStatus,
} from './boxo.order.store';
export { WalletSettlement, SettlementError } from './boxo.settlement';
export type { BoxoSettlement, BoxoSettlementResult } from './boxo.settlement';

// ── Miniapp adapters (per-category) ─────────────────────────────────────────
// Importing this barrel registers every built-in adapter (esim, hotels,
// billpay, games). The webhook route uses the registry to dispatch provider
// events to the right category handler.
export {
  registerAdapter,
  getAdapter,
  listAdapters,
  resolveCategoryIntent,
} from './adapters';
export type {
  MiniappAdapter,
  MiniappServiceState,
  MiniappIntentResolution,
} from './adapters';
export {
  createOrderIntent,
  createOrderPayment,
  getOrderPaymentStatus,
  confirmOrderPayment,
  intentDocId,
  paymentDocId,
} from './boxo.order.service';
export type { BoxoOrderServiceDeps, BoxoCompleter, BoxoCallerIdentity } from './boxo.order.service';

// ── Service-order public surface (used by /api/boxo/service-orders/* routes) ──
export {
  createServiceOrder,
  getServiceOrder,
  initiateServiceOrderPayment,
  refundServiceOrder,
  confirmServiceOrderPayment,
  markSimActivated,
  markSimExpired,
  notifyDataZero,
  notifyDataLow,
  serviceOrderDocId,
} from './service-order.service';
export type { ServiceOrderDeps, CreateServiceOrderResult } from './service-order.service';
export { canTransition, isTerminal, isPayable, isFulfilled, transitionOrder, ServiceOrderError } from './service-order';
export type { ServiceOrder, ServiceOrderStatus, ServiceOrderEvent } from './service-order';
export type { ServiceOrderInput } from './service-order.service';
export type { ServiceOrderStore as IServiceOrderStore } from './service-order.store';
export { FirestoreServiceOrderStore, MemoryServiceOrderStore } from './service-order.store';

import { boxoClient } from './boxo.client';
import { MariaDbBoxoOrderStore } from './boxo.order.store';
import { FirestoreServiceOrderStore } from './service-order.store';
import { WalletSettlement } from './boxo.settlement';
import type { BoxoCompleteOrderRequest, BoxoCompleteOrderResponse } from './boxo.types';
import type { BoxoOrderServiceDeps } from './boxo.order.service';
import type { ServiceOrderDeps } from './service-order.service';

/** Production wiring for the order service (MariaDB store + double-entry wallet settlement). */
export function boxoOrderDeps(): BoxoOrderServiceDeps {
  return {
    store: new MariaDbBoxoOrderStore(),
    settlement: new WalletSettlement(),
    boxo: {
      // Constructed lazily so a missing Boxo config fails inside the guarded
      // callback instead of after the user's wallet has been debited.
      completeOrder: (body: BoxoCompleteOrderRequest): Promise<BoxoCompleteOrderResponse> =>
        boxoClient().completeOrder(body),
    },
  };
}

/** Production wiring for the service-order service (Firestore store). */
export function serviceOrderDeps(): ServiceOrderDeps {
  return {
    store: new FirestoreServiceOrderStore(),
  };
}
