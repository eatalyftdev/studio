/**
 * @eatalyft/api-client — typed backend client (runtime-agnostic fetch).
 *
 * ONE base URL per environment, Firebase ID-token injection, exponential
 * backoff on 429/5xx, typed modules per domain. No business logic —
 * the server stays authoritative for RBAC, tiers, limits and quotes.
 */
import type {
  Booking,
  City,
  Country,
  FxCurrency,
  FxRate,
  HotelSummary,
  KycState,
  Listing,
  SignedFxQuote,
  WalletBalance,
} from '@eatalyft/types';

export type ApiEnv = 'dev' | 'staging' | 'prod';

const BASE_URLS: Record<ApiEnv, string> = {
  dev: 'http://localhost:5000',
  staging: 'https://staging.eatalyft.cm',
  prod: 'https://eatalyft.cm',
};

export class ApiError extends Error {
  status: number;
  code: string;
  payload: unknown;
  constructor(status: number, code: string, message: string, payload?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

export interface ClientOptions {
  env?: ApiEnv;
  baseUrl?: string;
  getIdToken?: () => Promise<string | null>;
  timeoutMs?: number;
  maxRetries?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function createClient(opts: ClientOptions = {}) {
  const base = (opts.baseUrl ?? BASE_URLS[opts.env ?? 'prod']).replace(/\/$/, '');
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const maxRetries = opts.maxRetries ?? 2;

  async function request<T>(path: string, init: RequestInit = {}, attempt = 0): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json', ...((init.headers as Record<string, string>) ?? {}) };
      if (opts.getIdToken && !headers.Authorization) {
        const token = await opts.getIdToken().catch(() => null);
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(`${base}${path}`, { ...init, headers, signal: controller.signal });
      const json = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        if ((res.status === 429 || res.status >= 500) && attempt < maxRetries) {
          await sleep(400 * 2 ** attempt);
          return request<T>(path, init, attempt + 1);
        }
        throw new ApiError(res.status, json.error ?? 'REQUEST_FAILED', json.message ?? `HTTP ${res.status}`, json);
      }
      return json as T;
    } finally {
      clearTimeout(timer);
    }
  }

  const get = <T,>(path: string) => request<T>(path);
  const post = <T,>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

  return {
    raw: request,
    fx: {
      rates: () => get<{ pivot: string; rates: FxRate[]; stale: boolean }>('/api/fx/rates'),
      currencies: () => get<{ base: string; currencies: FxCurrency[] }>('/api/fx/currencies'),
      detect: (country?: string) =>
        get<{ country: string; currency: string; isSupported: boolean }>(
          `/api/fx/detect${country ? `?country=${encodeURIComponent(country)}` : ''}`,
        ),
      quote: (body: { from: string; to: string; amountMinor: number; idempotencyKey?: string }) =>
        post<{ quote: SignedFxQuote }>('/api/fx/quote', body),
      preference: () => get<{ preference: { displayCurrency: string } | null }>('/api/fx/preference'),
      savePreference: (body: { currency: string }) => post('/api/fx/preference', body),
    },
    kyc: {
      status: () => get<KycState>('/api/kyc/status'),
      start: (body: { tier?: 1 | 2; callback?: string }) =>
        post<{ alreadyVerified: boolean; url: string | null }>('/api/kyc/start', body),
      retry: (body: { tier?: 1 | 2; callback?: string }) =>
        post<{ alreadyVerified: boolean; url: string | null }>('/api/kyc/retry', body),
    },
    wallet: {
      balances: () => get<{ base: string; legacyBalanceXaf: number; balances: WalletBalance[] }>('/api/wallet/balances'),
      transfer: (body: { recipientUid: string; amount: number; note?: string }) =>
        post('/api/wallet/transfer', body),
      convert: (quote: SignedFxQuote) => post('/api/wallet/convert', { quote }),
      credit: (body: { amount: number; ref?: string }) => post('/api/wallet/credit', body),
      debit: (body: { amount: number; ref?: string }) => post('/api/wallet/debit', body),
    },
    locations: {
      countries: () => get<{ items: Country[] }>('/api/locations/countries'),
      cities: (country: string) => get<{ items: City[] }>(`/api/locations/cities?country=${encodeURIComponent(country)}`),
    },
    listings: {
      list: (params: Record<string, string>) =>
        get<{ items: Listing[] }>(`/api/listings?${new URLSearchParams(params)}`),
      get: (id: string) => get<{ item: Listing }>(`/api/listings/${id}`),
      create: (body: unknown) => post<{ id: string }>('/api/listings', body),
    },
    hotels: {
      search: (params: { city: string; checkIn: string; checkOut: string; guests: number }) =>
        get<{ items: HotelSummary[] }>(`/api/hotels/search?${new URLSearchParams({ ...params, guests: String(params.guests) })}`),
      book: (body: { propertyId: string; roomTypeId: string; checkIn: string; checkOut: string; guests: number; idempotencyKey: string }) =>
        post<{ booking: Booking }>('/api/hotels/book', body),
      trips: () => get<{ items: Booking[] }>('/api/hotels/trips'),
    },
  };
}

export type ApiClient = ReturnType<typeof createClient>;
