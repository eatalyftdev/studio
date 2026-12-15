/**
 * mobile/shared/boxo.ts — Dual-mode Boxo mini-app launcher.
 *
 * One entry point (`launchBoxoMiniApp`) for every Boxo service card:
 *   1. Native path (EAS Dev Client / store build): loads
 *      `@appboxo/expo-boxo-sdk`, initialises it with `clientId`,
 *      `sandboxMode` (`EXPO_PUBLIC_BOXO_SANDBOX`) and the Stitch theme
 *      (`light`/`dark`), obtains Direct-Connect tokens via
 *      `POST /api/boxo/connect`, then opens the miniapp. Payment requests
 *      raised by the miniapp are relayed to the caller's handler (Stitch
 *      PaymentSheet / wallet PIN), registered via
 *      `POST /api/boxo/order-intents`, and settled via
 *      `POST /api/boxo/order-payments/{id}/confirm`.
 *   2. Expo Go path (native module absent): returns a portal route
 *      (`/boxo/{appId}`) so the caller navigates to the in-app Stitch
 *      Mini-App Portal, which is backed by the exact same APIs.
 *
 * The SDK is required lazily so Expo Go (which lacks the native module)
 * never crashes on import.
 */

import { api } from './api';
import { auth } from './firebase';
import { logger } from './logger';

// ── Categories (mirror the server Showroom registry keys) ───────────────────

export type BoxoCategory = 'esim' | 'giftcards' | 'games' | 'billpay' | 'hotels';

export const BOXO_CATEGORY_META: Record<BoxoCategory, { label: string; description: string }> = {
  esim: { label: 'Travel eSIM', description: 'Instant QR eSIM activation for 150+ destinations' },
  giftcards: { label: 'Gift Cards', description: 'Amazon, Apple, Steam, Netflix & PlayStation vouchers' },
  games: { label: 'Game Top-Ups', description: 'PUBG UC, Free Fire Diamonds, Roblox & EA FC Points' },
  billpay: { label: 'Bill Payments', description: 'Pay utilities, TV and telecom bills in XAF' },
  hotels: { label: 'Hotels', description: 'Stays paid securely from your EataLyft wallet' },
};

// ── Environment ─────────────────────────────────────────────────────────────

export const BOXO_CLIENT_ID = process.env.EXPO_PUBLIC_BOXO_CLIENT_ID?.trim() ?? '';

/** True when this build targets the Boxo sandbox (`EXPO_PUBLIC_BOXO_SANDBOX=true`). */
export function isBoxoSandbox(): boolean {
  return process.env.EXPO_PUBLIC_BOXO_SANDBOX === 'true';
}

// ── Services catalog ────────────────────────────────────────────────────────

export interface BoxoService {
  category: string;
  appId: string;
  label: string;
  /** True when resolved through the single shared miniapp id fallback. */
  fallback?: boolean;
  /** Launch metadata (`{ category }`) forwarded to the miniapp. */
  metadata?: { category: string };
}

/** Load launchable Boxo services from `GET /api/boxo/services[?sandbox=true]`. */
export async function fetchBoxoServices(): Promise<BoxoService[]> {
  const query = isBoxoSandbox() ? '?sandbox=true' : '';
  const res = await api.get<{ success: boolean; sandbox: boolean; configured: boolean; services: BoxoService[] }>(
    `/api/boxo/services${query}`,
  );
  return res.services ?? [];
}

// ── Direct Connect ──────────────────────────────────────────────────────────

export interface BoxoConnectResult {
  token: string;
  refreshToken: string;
}

/**
 * Exchange the user's Firebase ID token for miniapp-scoped Boxo tokens via
 * `POST /api/boxo/connect`. Tokens are returned to the caller and must never
 * be logged or persisted beyond the SDK session.
 */
export async function connectBoxo(appId: string): Promise<BoxoConnectResult> {
  const res = await api.post<{ token: string; refresh_token: string }>('/api/boxo/connect', { app_id: appId });
  return { token: res.token, refreshToken: res.refresh_token };
}

// ── Order intents + confirmation ────────────────────────────────────────────

export interface BoxoOrderIntentInput {
  kind: string;
  amount: string | number;
  currency: string;
  miniappOrderId: string;
  metadata?: Record<string, unknown>;
}

export interface BoxoOrderIntentResult {
  miniappOrderId: string;
  amount: string | number;
  currency: string;
  status: string;
}

/** Pre-register a host order intent via `POST /api/boxo/order-intents`. */
export async function createBoxoOrderIntent(input: BoxoOrderIntentInput): Promise<BoxoOrderIntentResult> {
  return api.post<BoxoOrderIntentResult>('/api/boxo/order-intents', input);
}

/** Settle a Boxo order payment via `POST /api/boxo/order-payments/{id}/confirm`. */
export async function confirmBoxoOrderPayment(
  orderPaymentId: string,
  status: 'paid' | 'failed' | 'cancelled',
): Promise<{ success: boolean; status: string }> {
  return api.post<{ success: boolean; status: string }>(
    `/api/boxo/order-payments/${encodeURIComponent(orderPaymentId)}/confirm`,
    { status },
  );
}

// ── Native SDK detection ────────────────────────────────────────────────────

/** Minimal structural view of the native SDK (loaded lazily, may be absent). */
interface BoxoNativeModule {
  setConfig?: (config: Record<string, unknown>) => void;
  setAuthTokens?: (appId: string, tokens: { token: string; refresh_token: string }) => void;
  setAuthCode?: (appId: string, authCode: string) => void;
  addAuthListener?: (listener: (event: { appId: string }) => void) => { remove?: () => void };
  logout?: () => void;
  openMiniapp?: (options: Record<string, unknown>) => void;
  paymentEvents?: {
    subscribe?: (cb: (event: Record<string, unknown>) => void) => void;
    send?: (payload: Record<string, unknown>) => void;
  };
}

function loadBoxoNative(): BoxoNativeModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    const mod = require('@appboxo/expo-boxo-sdk') as BoxoNativeModule;
    return typeof mod?.openMiniapp === 'function' ? mod : null;
  } catch {
    return null;
  }
}

/** True when the native Boxo SDK is present (EAS Dev Client / store build). */
export function isNativeBoxoAvailable(): boolean {
  return loadBoxoNative() !== null;
}

// ── Launcher ────────────────────────────────────────────────────────────────

export interface BoxoPaymentRequestInfo {
  appId: string;
  orderPaymentId?: string;
  miniappOrderId?: string;
  amount?: number;
  currency?: string;
}

/**
 * Host payment handler (e.g. shows the Stitch PaymentSheet / wallet PIN).
 * Resolve `true` when the user paid, `false` to cancel.
 */
export type BoxoPaymentRequestHandler = (info: BoxoPaymentRequestInfo) => Promise<boolean>;

export interface LaunchBoxoOptions {
  appId: string;
  /** Service category forwarded as `{ category }` launch metadata (single-ID fallback). */
  category?: string;
  /** Stitch theme mode mapped to the SDK theme (`light`/`dark`). */
  themeMode?: 'light' | 'dark';
  language?: string;
  userId?: string;
  /** Invoked for every miniapp payment request (native path only). */
  onPaymentRequest?: BoxoPaymentRequestHandler;
}

export type BoxoLaunchResult = { mode: 'native' } | { mode: 'portal'; route: string };

let paymentListenerRegistered = false;
let authListenerRegistered = false;
let signOutHookRegistered = false;
let hadSignedInUser = false;

/**
 * Register the native Boxo auth listener once. When a miniapp requests auth,
 * exchange a fresh Direct-Connect token server-side and return it via
 * `Boxo.setAuthCode(appId, token)`. Also clears miniapp storage
 * (`Boxo.logout()`) whenever the Firebase session signs out.
 */
export function registerBoxoAuthListener(): void {
  const boxo = loadBoxoNative();
  if (!boxo) return;

  if (!authListenerRegistered && typeof boxo.addAuthListener === 'function') {
    boxo.addAuthListener((event) => {
      const appId = event?.appId;
      if (!appId) return;
      void connectBoxo(appId)
        .then((tokens) => boxo.setAuthCode?.(appId, tokens.token))
        .catch((e) => {
          logger.warn('boxo', 'auth listener token exchange failed', { appId, error: (e as Error).message });
        });
    });
    authListenerRegistered = true;
  }

  if (!signOutHookRegistered) {
    signOutHookRegistered = true;
    auth.onAuthStateChanged((user: { uid: string } | null) => {
      if (user) {
        hadSignedInUser = true;
      } else if (hadSignedInUser) {
        hadSignedInUser = false;
        logoutBoxo();
      }
    });
  }
}

/** Clear all Boxo miniapp storage/session data. Call on sign-out. */
export function logoutBoxo(): void {
  try {
    loadBoxoNative()?.logout?.();
  } catch (e) {
    logger.warn('boxo', 'logout failed', { error: (e as Error).message });
  }
}

/**
 * Launch a Boxo miniapp.
 * - Native SDK present → connect, configure (clientId/sandbox/theme), open.
 * - Expo Go → returns `{ mode: 'portal', route: '/boxo/{appId}' }` for the
 *   caller (a screen) to navigate to.
 */
export async function launchBoxoMiniApp(options: LaunchBoxoOptions): Promise<BoxoLaunchResult> {
  const { appId } = options;
  const theme = options.themeMode ?? 'dark';
  const boxo = loadBoxoNative();

  if (!boxo) {
    return { mode: 'portal', route: `/boxo/${encodeURIComponent(appId)}` };
  }

  if (!BOXO_CLIENT_ID) {
    throw new Error('BOXO_NOT_CONFIGURED: set EXPO_PUBLIC_BOXO_CLIENT_ID for this build.');
  }

  const user = auth.currentUser;
  if (!user) throw new Error('AUTHENTICATION_REQUIRED');

  boxo.setConfig?.({
    clientId: BOXO_CLIENT_ID,
    userId: options.userId ?? user.uid,
    language: options.language,
    theme,
    sandboxMode: isBoxoSandbox(),
    multitaskMode: false,
    isDebug: __DEV__,
    showPermissionsPage: true,
    showClearCache: true,
    showAboutPage: false,
    consentScreenConfig: {
      title: 'Continue with EataLyft',
      requiredFieldsDescription: 'EataLyft will share only the details needed to create your services account.',
      noRequiredFieldsDescription: 'Continue to EataLyft services.',
      allowButtonTitle: 'Continue',
      cancelButtonTitle: 'Cancel',
    },
  });

  // Direct Connect: mint miniapp-scoped tokens server-side, then hand them to the SDK.
  registerBoxoAuthListener();
  const tokens = await connectBoxo(appId);
  boxo.setAuthTokens?.(appId, { token: tokens.token, refresh_token: tokens.refreshToken });

  if (options.onPaymentRequest && !paymentListenerRegistered && typeof boxo.paymentEvents?.subscribe === 'function') {
    const handler = options.onPaymentRequest;
    boxo.paymentEvents.subscribe((event) => {
      void handleNativePaymentEvent(boxo, event, handler);
    });
    paymentListenerRegistered = true;
  }

  boxo.openMiniapp?.({
    appId,
    ...(options.category ? { data: { category: options.category } } : {}),
    theme,
    enableSplash: true,
    saveState: true,
    pageAnimation: 'BOTTOM_TO_TOP',
  });

  logger.info('boxo', 'miniapp launched (native)', { appId, sandbox: isBoxoSandbox() });
  return { mode: 'native' };
}

async function handleNativePaymentEvent(
  boxo: BoxoNativeModule,
  event: Record<string, unknown>,
  handler: BoxoPaymentRequestHandler,
): Promise<void> {
  const paymentEvent = (event.payment_event ?? {}) as Record<string, unknown>;
  const orderPaymentId = typeof paymentEvent.order_payment_id === 'string' ? paymentEvent.order_payment_id : undefined;
  const appId = typeof event.app_id === 'string' ? event.app_id : '';

  let paid = false;
  try {
    // Pre-register the host intent (best effort — the platform flow also
    // creates a validated intent when this has not been called).
    if (orderPaymentId) {
      await createBoxoOrderIntent({
        kind: 'boxo_payment',
        amount: typeof paymentEvent.amount === 'number' ? paymentEvent.amount : 0,
        currency: typeof paymentEvent.currency === 'string' ? paymentEvent.currency : 'XAF',
        miniappOrderId: orderPaymentId,
      }).catch((e) => {
        logger.warn('boxo', 'order intent pre-registration skipped', { error: (e as Error).message });
        return null;
      });
    }

    paid = await handler({
      appId,
      orderPaymentId,
      miniappOrderId: typeof paymentEvent.miniapp_order_id === 'string' ? paymentEvent.miniapp_order_id : undefined,
      amount: typeof paymentEvent.amount === 'number' ? paymentEvent.amount : undefined,
      currency: typeof paymentEvent.currency === 'string' ? paymentEvent.currency : undefined,
    });
  } catch (e) {
    logger.warn('boxo', 'payment handler failed', { error: (e as Error).message });
    paid = false;
  }

  if (orderPaymentId) {
    await confirmBoxoOrderPayment(orderPaymentId, paid ? 'paid' : 'cancelled').catch((e) => {
      logger.warn('boxo', 'confirm skipped', { error: (e as Error).message });
      return null;
    });
  }

  boxo.paymentEvents?.send?.({
    app_id: appId,
    payment_event: { ...paymentEvent, status: paid ? 'success' : 'cancelled' },
  });
  if (appId) boxo.openMiniapp?.({ appId });
}
