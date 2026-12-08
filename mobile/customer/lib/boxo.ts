import type { ConfigOptions } from '@appboxo/expo-boxo-sdk';

type BoxoModule = typeof import('@appboxo/expo-boxo-sdk');

const CLIENT_ID = process.env.EXPO_PUBLIC_BOXO_CLIENT_ID?.trim();
const MINIAPP_ID = process.env.EXPO_PUBLIC_BOXO_MINIAPP_ID?.trim();

function requireBoxoConfiguration(): { clientId: string; miniappId: string } {
  if (!CLIENT_ID || !MINIAPP_ID) {
    throw new Error('BOXO_NOT_CONFIGURED: set the public host client ID and approved miniapp ID for this build.');
  }
  return { clientId: CLIENT_ID, miniappId: MINIAPP_ID };
}

let cachedModule: BoxoModule | null = null;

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

export async function openBoxoServices(userId?: string, language?: string): Promise<void> {
  const { clientId, miniappId } = requireBoxoConfiguration();
  const Boxo = loadBoxo();
  Boxo.setConfig(configFor(clientId, userId, language));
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
