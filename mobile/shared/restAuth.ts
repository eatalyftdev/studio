import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export interface RestAuthSession {
  uid: string;
  email: string;
  displayName: string;
  idToken: string;
  refreshToken: string;
  expiresAt: number;
}

const SESSION_KEY = 'eatalyft_rest_auth_session_v1';

function getApiKey(): string {
  return (process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '').trim();
}

export async function saveRestSession(session: RestAuthSession): Promise<void> {
  const raw = JSON.stringify(session);
  if (Platform.OS === 'web') {
    try {
      window.localStorage.setItem(SESSION_KEY, raw);
    } catch {}
    return;
  }
  await SecureStore.setItemAsync(SESSION_KEY, raw).catch(() => {});
}

export async function getRestSession(): Promise<RestAuthSession | null> {
  try {
    const raw =
      Platform.OS === 'web'
        ? window.localStorage.getItem(SESSION_KEY)
        : await SecureStore.getItemAsync(SESSION_KEY);
    return raw ? (JSON.parse(raw) as RestAuthSession) : null;
  } catch {
    return null;
  }
}

export async function clearRestSession(): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {}
    return;
  }
  await SecureStore.deleteItemAsync(SESSION_KEY).catch(() => {});
}

export async function firebaseRestSignUp(
  email: string,
  password: string,
  displayName?: string,
): Promise<RestAuthSession> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('Firebase API key is missing in mobile/customer/.env');
  }

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        returnSecureToken: true,
      }),
    },
  );

  const data = await res.json();
  if (!res.ok || !data?.localId) {
    const code = String(data?.error?.message || 'SIGNUP_FAILED');
    if (code.includes('EMAIL_EXISTS')) {
      throw new Error('An account with this email already exists. Please sign in.');
    }
    if (code.includes('WEAK_PASSWORD')) {
      throw new Error('Password is too weak. Use at least 8 characters.');
    }
    if (code.includes('API_KEY_HTTP_REFERRER_BLOCKED')) {
      throw new Error('API key has an HTTP referrer restriction in Google Cloud Console. Allow mobile/empty referrers.');
    }
    throw new Error(`Firebase Auth error (${code})`);
  }

  const cleanName = (displayName || '').trim() || email.split('@')[0];
  if (cleanName && data.idToken) {
    fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:update?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idToken: data.idToken,
          displayName: cleanName,
          returnSecureToken: false,
        }),
      },
    ).catch(() => {});
  }

  const session: RestAuthSession = {
    uid: String(data.localId),
    email: String(data.email || email.trim().toLowerCase()),
    displayName: cleanName,
    idToken: String(data.idToken),
    refreshToken: String(data.refreshToken || ''),
    expiresAt: Date.now() + Number(data.expiresIn || 3600) * 1000,
  };
  await saveRestSession(session);
  return session;
}

export async function firebaseRestSignIn(
  email: string,
  password: string,
): Promise<RestAuthSession> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error('Firebase API key is missing in mobile/customer/.env');
  }

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
        returnSecureToken: true,
      }),
    },
  );

  const data = await res.json();
  if (!res.ok || !data?.localId) {
    const code = String(data?.error?.message || 'LOGIN_FAILED');
    if (
      code.includes('INVALID_LOGIN_CREDENTIALS') ||
      code.includes('EMAIL_NOT_FOUND') ||
      code.includes('INVALID_PASSWORD')
    ) {
      throw new Error('Incorrect email or password. Please check and try again.');
    }
    if (code.includes('TOO_MANY_ATTEMPTS_TRY_LATER')) {
      throw new Error('Too many failed attempts. Please wait a moment and try again.');
    }
    if (code.includes('API_KEY_HTTP_REFERRER_BLOCKED')) {
      throw new Error('API key has an HTTP referrer restriction in Google Cloud Console.');
    }
    throw new Error(`Firebase Auth error (${code})`);
  }

  const session: RestAuthSession = {
    uid: String(data.localId),
    email: String(data.email || email.trim().toLowerCase()),
    displayName: String(data.displayName || email.split('@')[0]),
    idToken: String(data.idToken),
    refreshToken: String(data.refreshToken || ''),
    expiresAt: Date.now() + Number(data.expiresIn || 3600) * 1000,
  };
  await saveRestSession(session);
  return session;
}
export async function firestoreRestUpsertDoc(
  collectionName: string,
  docId: string,
  idToken: string,
  fields: Record<string, string | number | boolean>,
): Promise<void> {
  const projectId = (process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'eatalyft-d0038').trim();
  const formattedFields: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (typeof v === 'number') {
      formattedFields[k] = Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    } else if (typeof v === 'boolean') {
      formattedFields[k] = { booleanValue: v };
    } else {
      formattedFields[k] = { stringValue: String(v) };
    }
  }
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${encodeURIComponent(collectionName)}/${encodeURIComponent(docId)}`;
  const response = await fetch(url, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ fields: formattedFields }),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const reason = payload?.error?.message || payload?.error?.status || response.statusText;
    throw new Error(`Firebase profile provisioning failed (${response.status}): ${reason}`);
  }
}