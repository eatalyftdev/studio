import { auth } from './firebase';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://eatalyft.cm';

export class ApiError extends Error {
  constructor(public readonly code: string | undefined, message: string, public readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, options: RequestInit = {}, retries = 2): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...((options.headers as Record<string, string>) ?? {}) };
  try {
    const token = await auth.currentUser?.getIdToken().catch(() => null);
    if (token) headers.Authorization = `Bearer ${token}`;
  } catch {
    // signed out — public endpoints still work
  }
  let lastErr: unknown = null;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
      const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) throw new ApiError(json.error, json.message || json.error || `HTTP ${res.status}`, res.status);
      return json as T;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      lastErr = e;
      await new Promise((r) => setTimeout(r, 400 * 2 ** i));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Network error.');
}

export const api = {
  request: <T,>(path: string, init?: RequestInit) => request<T>(path, init),
  get: <T,>(path: string) => request<T>(path),
  post: <T,>(path: string, body?: object) => request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T,>(path: string, body?: object) => request<T>(path, { method: 'PATCH', body: body === undefined ? undefined : JSON.stringify(body) }),
  del: <T,>(path: string) => request<T>(path, { method: 'DELETE' }),
};
