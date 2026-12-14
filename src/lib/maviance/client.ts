/**
 * Maviance Smobilpay S3P v3.2 server-side client.
 *
 * Credentials are used only to mint OAuth2 client_credentials tokens. Tokens
 * are cached until 60 seconds before expiry. This module intentionally does
 * not mark orders paid; callers must persist PTN/trid and wait for a verified
 * callback or a server-side /verifytx result.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface MavianceConfig {
  apiBaseUrl: string;
  publicKey: string;
  secretKey: string;
  webhookSecret?: string;
}

export interface MavianceQuote {
  quoteId: string;
  priceLocalCur: number;
  localCur: string;
  expiresIn?: number;
  [key: string]: unknown;
}

export interface MavianceCollectResult {
  ptn: string;
  status: 'PENDING' | 'SUCCESS' | 'ERRORED' | 'REVERSED' | string;
  trid: string;
  [key: string]: unknown;
}

export interface MavianceWebhookPayload {
  timestamp?: string;
  trid: string;
  errorCode?: string;
  status: 'SUCCESS' | 'ERRORED' | 'REVERSED' | 'PENDING' | string;
}

export type MavianceFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function readConfig(): MavianceConfig | null {
  const apiBaseUrl = process.env.MAVIANCE_API_BASE_URL?.trim().replace(/\/+$/, '');
  const publicKey = process.env.MAVIANCE_PUBLIC_KEY?.trim();
  const secretKey = process.env.MAVIANCE_SECRET_KEY?.trim();
  if (!apiBaseUrl || !publicKey || !secretKey) return null;
  if ([apiBaseUrl, publicKey, secretKey].some((v) => /^(your-|replace-|example|xxx)/i.test(v))) return null;
  return {
    apiBaseUrl,
    publicKey,
    secretKey,
    webhookSecret: process.env.MAVIANCE_WEBHOOK_SECRET || undefined,
  };
}

export function isMavianceConfigured(): boolean {
  return readConfig() !== null;
}

export class MavianceClient {
  private accessToken: string | null = null;
  private tokenExpiresAt = 0;
  private readonly catalogCache = new Map<string, { expiresAt: number; value: unknown }>();

  private async cachedCatalog<T>(key: string, load: () => Promise<T>): Promise<T> {
    const cached = this.catalogCache.get(key);
    if (cached && this.now() < cached.expiresAt) return cached.value as T;
    const value = await load();
    this.catalogCache.set(key, { value, expiresAt: this.now() + 24 * 60 * 60 * 1000 });
    return value;
  }

  constructor(
    private readonly config: MavianceConfig,
    private readonly fetcher: MavianceFetch = fetch,
    private readonly now: () => number = Date.now,
  ) {}

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && this.now() < this.tokenExpiresAt - 60_000) {
      return this.accessToken;
    }

    const credentials = Buffer.from(`${this.config.publicKey}:${this.config.secretKey}`).toString('base64');
    const response = await this.fetcher(`${this.config.apiBaseUrl}/oauth/token`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: 'grant_type=client_credentials',
      cache: 'no-store',
    });
    const body = await response.json().catch(() => null) as {
      access_token?: string;
      expires_in?: number;
    } | null;
    if (!response.ok || !body?.access_token || !Number.isFinite(body.expires_in) || Number(body.expires_in) <= 0) {
      throw new MavianceError('MAVIANCE_AUTH_FAILED', response.status);
    }

    this.accessToken = body.access_token;
    this.tokenExpiresAt = this.now() + Number(body.expires_in) * 1000;
    return this.accessToken;
  }

  private async request<T>(
    path: string,
    options: { method?: 'GET' | 'POST'; query?: Record<string, string | number | undefined>; body?: unknown } = {},
  ): Promise<T> {
    const token = await this.getAccessToken();
    const url = new URL(`${this.config.apiBaseUrl}/v2/${path.replace(/^\/+/, '')}`);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
    }
    const response = await this.fetcher(url, {
      method: options.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      cache: 'no-store',
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const errorCode = typeof data?.errorCode === 'string' ? data.errorCode : undefined;
      throw new MavianceError(errorCode ?? 'MAVIANCE_REQUEST_FAILED', response.status);
    }
    return data as T;
  }

  ping<T = { status: string; version?: string }>(): Promise<T> {
    return this.request<T>('ping');
  }

  getAccount<T = Record<string, unknown>>(): Promise<T> {
    return this.request<T>('account');
  }

  getMerchants<T = unknown[]>(): Promise<T> {
    return this.cachedCatalog('merchant', () => this.request<T>('merchant'));
  }

  getServices<T = unknown[]>(merchant: string): Promise<T> {
    return this.cachedCatalog(`service:${merchant}`, () => this.request<T>('service', { query: { merchant } }));
  }

  getCollectionPackages<T = unknown[]>(merchant?: string, serviceid?: string): Promise<T> {
    return this.cachedCatalog(`cashout:${merchant ?? '*'}:${serviceid ?? '*'}`, () =>
      this.request<T>('cashout', { query: { merchant, serviceid } }));
  }

  getPayoutPackages<T = unknown[]>(merchant?: string, serviceid?: string): Promise<T> {
    return this.cachedCatalog(`cashin:${merchant ?? '*'}:${serviceid ?? '*'}`, () =>
      this.request<T>('cashin', { query: { merchant, serviceid } }));
  }

  getBills<T = unknown[]>(merchant: string, serviceid: string, serviceNumber: string): Promise<T> {
    return this.request<T>('bill', { query: { merchant, serviceid, serviceNumber } });
  }

  getTopups<T = unknown[]>(merchant?: string, serviceid?: string): Promise<T> {
    return this.cachedCatalog(`topup:${merchant ?? '*'}:${serviceid ?? '*'}`, () =>
      this.request<T>('topup', { query: { merchant, serviceid } }));
  }

  getVouchers<T = unknown[]>(merchant?: string, serviceid?: string): Promise<T> {
    return this.cachedCatalog(`voucher:${merchant ?? '*'}:${serviceid ?? '*'}`, () =>
      this.request<T>('voucher', { query: { merchant, serviceid } }));
  }

  getProducts<T = unknown[]>(merchant?: string, serviceid?: string): Promise<T> {
    return this.cachedCatalog(`product:${merchant ?? '*'}:${serviceid ?? '*'}`, () =>
      this.request<T>('product', { query: { merchant, serviceid } }));
  }

  getSubscriptions<T = unknown[]>(merchant: string, serviceid: string, serviceNumber: string): Promise<T> {
    return this.request<T>('subscription', { query: { merchant, serviceid, serviceNumber } });
  }

  verifyServiceNumber<T = { valid: boolean }>(
    merchant: string,
    serviceid: string,
    serviceNumber: string,
  ): Promise<T> {
    return this.request<T>('verify', { query: { merchant, serviceid, serviceNumber } });
  }

  quote<T extends MavianceQuote = MavianceQuote>(payItemId: string, amount: number): Promise<T> {
    if (!payItemId || !Number.isInteger(amount) || amount < 0) {
      throw new MavianceError('INVALID_QUOTE_INPUT', 400);
    }
    return this.request<T>('quotestd', { method: 'POST', body: { payItemId, amount } });
  }

  collect<T extends MavianceCollectResult = MavianceCollectResult>(input: {
    quoteId: string;
    serviceNumber: string;
    customerPhonenumber?: string;
    trid: string;
  }): Promise<T> {
    if (!input.quoteId || !input.serviceNumber || !input.trid) {
      throw new MavianceError('INVALID_COLLECTION_INPUT', 400);
    }
    return this.request<T>('collectstd', { method: 'POST', body: input });
  }

  verifyTransaction<T = Record<string, unknown>>(trid: string): Promise<T> {
    if (!trid) throw new MavianceError('INVALID_TRANSACTION_REFERENCE', 400);
    return this.request<T>('verifytx', { query: { trid } });
  }
}

export class MavianceError extends Error {
  constructor(public readonly code: string, public readonly status: number) {
    super(code);
    this.name = 'MavianceError';
  }
}

let singleton: MavianceClient | null = null;
let singletonConfigKey = '';

export function getMavianceClient(): MavianceClient {
  const config = readConfig();
  if (!config) throw new MavianceError('MAVIANCE_NOT_CONFIGURED', 503);
  const key = `${config.apiBaseUrl}\u0000${config.publicKey}\u0000${config.secretKey}`;
  if (!singleton || singletonConfigKey !== key) {
    singleton = new MavianceClient(config);
    singletonConfigKey = key;
  }
  return singleton;
}

/** Verify the HMAC-SHA1 signature over the exact raw callback body bytes. */
export function verifyMavianceWebhookSignature(
  rawBody: string,
  signature: string | null | undefined,
  secret = process.env.MAVIANCE_WEBHOOK_SECRET,
): boolean {
  if (!secret || !signature) return false;
  const expected = createHmac('sha1', secret).update(rawBody, 'utf8').digest('hex');
  const actual = signature.trim().toLowerCase();
  if (!/^[a-f0-9]{40}$/.test(actual)) return false;
  const expectedBuffer = Buffer.from(expected, 'hex');
  const actualBuffer = Buffer.from(actual, 'hex');
  return expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer);
}

export function normalizeMavianceStatus(status: string): 'pending' | 'success' | 'failed' | 'reversed' {
  switch (status.toUpperCase()) {
    case 'SUCCESS': return 'success';
    case 'ERRORED': return 'failed';
    case 'REVERSED': return 'reversed';
    default: return 'pending';
  }
}
