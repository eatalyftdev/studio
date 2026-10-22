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
export { loadBoxoConfig, isBoxoConfigured } from './boxo.config';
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
  FirestoreBoxoOrderStore,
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
export {
  createOrderIntent,
  createOrderPayment,
  getOrderPaymentStatus,
  confirmOrderPayment,
  intentDocId,
  paymentDocId,
} from './boxo.order.service';
export type { BoxoOrderServiceDeps, BoxoCompleter, BoxoCallerIdentity } from './boxo.order.service';

import { boxoClient } from './boxo.client';
import { FirestoreBoxoOrderStore } from './boxo.order.store';
import { WalletSettlement } from './boxo.settlement';
import type { BoxoCompleteOrderRequest, BoxoCompleteOrderResponse } from './boxo.types';
import type { BoxoOrderServiceDeps } from './boxo.order.service';

/** Production wiring for the order service (Firestore store + wallet settlement). */
export function boxoOrderDeps(): BoxoOrderServiceDeps {
  return {
    store: new FirestoreBoxoOrderStore(),
    settlement: new WalletSettlement(),
    boxo: {
      // Constructed lazily so a missing Boxo config fails inside the guarded
      // callback instead of after the user's wallet has been debited.
      completeOrder: (body: BoxoCompleteOrderRequest): Promise<BoxoCompleteOrderResponse> =>
        boxoClient().completeOrder(body),
    },
  };
}
