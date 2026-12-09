import { Alert } from 'react-native';
import type { ConfigOptions } from '@appboxo/expo-boxo-sdk';
import { auth } from '../../shared/firebase';
import { auth } from '../../shared/firebase';

type BoxoModule = typeof import('@appboxo/expo-boxo-sdk');

const CLIENT_ID = process.env.EXPO_PUBLIC_BOXO_CLIENT_ID?.trim();
const MINIAPP_ID = process.env.EXPO_PUBLIC_BOXO_MINIAPP_ID?.trim();
const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || process.env.EXPO_PUBLIC_APP_URL || '').replace(/\\/+$/, '');
const API_BASE_URL = (process.env.EXPO_PUBLIC_API_BASE_URL || process.env.EXPO_PUBLIC_APP_URL || '').replace(/\/+$/, '');

function requireBoxoConfiguration(): { clientId: string; miniappId: string } {
  if (!CLIENT_ID || !MINIAPP_ID) {
    throw new Error('BOXO_NOT_CONFIGURED: set the public host client ID and approved miniapp ID for this build.');
  }
  return { clientId: CLIENT_ID, miniappId: MINIAPP_ID };
}

let cachedModule: BoxoModule | null = null;
let paymentListenerRegistered = false;
let authListenerRegistered = false;

function loadBoxo(): BoxoModule {
  if (!cachedModule) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedModule = require('@appboxo/expo-boxo-sdk') as BoxoModule;
  }
  return cachedModule;
}

function configFor(clientId: string, userId?: string, language?: string): ConfigOptions {
  return {
    clientId,
    userId,
    language,
    theme: 'dark',
    sandboxMode: __DEV__,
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
  };
}

type BoxoQuote = {
  currency: string;
  originalBoxoAmount: number;
  serviceMarkupAmount: number;
  serviceMarkupPercent: number;
  platformFeeAmount: number;
  platformFeePercent: number;
  totalFeeAmount: number;
  totalFeePercent: number;
  customerTotal: number;
};

async function getBoxoQuote(orderPaymentId: string): Promise<BoxoQuote> {
  if (!API_BASE_URL) throw new Error('EATALYFT_API_URL_NOT_CONFIGURED');
  const user = auth.currentUser;
  if (!user) throw new Error('AUTHENTICATION_REQUIRED');
  const token = await user.getIdToken();
  const response = await fetch(
    `${API_BASE_URL}/api/boxo/order-payments/${encodeURIComponent(orderPaymentId)}/quote`,
    { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' },
  );
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) {
    throw new Error(body?.error || 'BOXO_QUOTE_UNAVAILABLE');
  }
  return body as BoxoQuote;
}

async function confirmBoxoOrderPayment(
  orderPaymentId: string,
  status: 'paid' | 'failed' | 'cancelled',
): Promise<{ success: boolean; status: string; failReason?: string }> {
  if (!API_BASE_URL) throw new Error('EATALYFT_API_URL_NOT_CONFIGURED');
  const user = auth.currentUser;
  if (!user) throw new Error('AUTHENTICATION_REQUIRED');
  const token = await user.getIdToken();
  const response = await fetch(
    `${API_BASE_URL}/api/boxo/order-payments/${encodeURIComponent(orderPaymentId)}/confirm`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status }),
    },
  );
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error_code || 'BOXO_PAYMENT_CONFIRMATION_FAILED');
  return body;
}

function sendBoxoPaymentResult(boxo: any, event: any, status: 'success' | 'failed' | 'cancelled') {
  boxo.paymentEvents?.send?.({
    app_id: event.app_id,
    payment_event: {
      ...event.payment_event,
      status,
    },
  });
  boxo.openMiniapp?.(event.app_id);
}

async function handleBoxoPaymentEvent(boxo: any, event: any): Promise<void> {
  const orderPaymentId = event?.payment_event?.order_payment_id;
  if (!orderPaymentId) return;

  try {
    boxo.hideMiniapps?.();
    const quote = await getBoxoQuote(orderPaymentId);
    const message = [
      `Original order: ${quote.originalBoxoAmount.toLocaleString()} ${quote.currency}`,
      `Service markup (${quote.serviceMarkupPercent}%): +${quote.serviceMarkupAmount.toLocaleString()} ${quote.currency}`,
      `Platform Fee (${quote.platformFeePercent}%): +${quote.platformFeeAmount.toLocaleString()} ${quote.currency}`,
      `Total fees: ${quote.totalFeePercent}%`,
      '',
      `You will pay: ${quote.customerTotal.toLocaleString()} ${quote.currency}`,
      '',
      'Payment method: EataLyft Wallet',
    ].join('\n');

    Alert.alert('Confirm Boxo payment', message, [
      {
        text: 'Cancel',
        style: 'cancel',
        onPress: () => {
          void confirmBoxoOrderPayment(orderPaymentId, 'cancelled')
            .finally(() => sendBoxoPaymentResult(boxo, event, 'cancelled'));
        },
      },
      {
        text: 'Pay from Wallet',
        onPress: () => {
          void confirmBoxoOrderPayment(orderPaymentId, 'paid')
            .then((result) => sendBoxoPaymentResult(boxo, event, result.success ? 'success' : 'failed'))
            .catch(() => sendBoxoPaymentResult(boxo, event, 'failed'));
        },
      },
    ], { cancelable: false });
  } catch {
    sendBoxoPaymentResult(boxo, event, 'failed');
  }
}

function registerBoxoAuthListener(): void {
  if (authListenerRegistered) return;
  const boxo = loadBoxo() as any;
  if (typeof boxo.addAuthListener !== 'function' || typeof boxo.setAuthTokens !== 'function') {
    throw new Error('BOXO_AUTH_LISTENER_UNAVAILABLE');
  }
  boxo.addAuthListener((authEvent: any) => {
    void (async () => {
      const appId = typeof authEvent === 'string'
        ? authEvent
        : String(authEvent?.appId ?? authEvent?.app_id ?? MINIAPP_ID ?? '');
      if (!appId || appId !== MINIAPP_ID) throw new Error('BOXO_APP_ID_MISMATCH');
      if (!API_BASE_URL) throw new Error('EATALYFT_API_URL_NOT_CONFIGURED');
      const user = auth.currentUser;
      if (!user) throw new Error('AUTHENTICATION_REQUIRED');

      const idToken = await user.getIdToken();
      const response = await fetch(`${API_BASE_URL}/api/boxo/connect`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ app_id: appId }),
        cache: 'no-store',
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.token || !body?.refresh_token) {
        throw new Error(body?.error_code || 'BOXO_CONNECT_FAILED');
      }
      // These are miniapp-scoped Boxo tokens, not Firebase credentials.
      boxo.setAuthTokens(appId, {
        token: body.token,
        refresh_token: body.refresh_token,
      });
    })().catch((error) => {
      const code = error instanceof Error ? error.message : 'BOXO_CONNECT_FAILED';
      console.warn('[Boxo] Direct Connect failed:', code);
    });
  });
  authListenerRegistered = true;
}

function registerBoxoPaymentListener(): void {
  if (paymentListenerRegistered) return;
  const boxo = loadBoxo() as any;
  if (typeof boxo.paymentEvents?.subscribe !== 'function') {
    throw new Error('BOXO_PAYMENT_EVENTS_UNAVAILABLE');
  }
  boxo.paymentEvents.subscribe((event: any) => {
    void handleBoxoPaymentEvent(boxo, event);
  });
  paymentListenerRegistered = true;
}

export async function openBoxoServices(userId?: string, language?: string): Promise<void> {
  const { clientId, miniappId } = requireBoxoConfiguration();
  const Boxo = loadBoxo();
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('AUTHENTICATION_REQUIRED');
  registerBoxoAuthListener();
  registerBoxoPaymentListener();
  Boxo.setConfig(configFor(clientId, userId ?? currentUser.uid, language));
  Boxo.openMiniapp({
    appId: miniappId,
    theme: 'dark',
    enableSplash: true,
    saveState: true,
    pageAnimation: 'BOTTOM_TO_TOP',
  });
}

export async function logoutBoxo(): Promise<void> {
  try {
    const Boxo = loadBoxo();
    Boxo.logout();
  } catch {
    // Boxo is unavailable in Expo Go and before the native module is installed.
  }
}
