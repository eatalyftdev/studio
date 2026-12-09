/**
 * @fileOverview Boxo adapter — host-app → Boxo platform HTTP client.
 *
 * Server-only. Only contains calls EataLyft's host-app backend makes TO the
 * Boxo platform:
 *   • `POST /api/v1/orders/complete-order/` — settlement callback after the
 *     host processes the user's payment (BoxoPayments step 3).
 *   • `POST /api/v1/connect/` — identity handoff for Boxo Connect.
 *   • `POST /api/v1/accounts/consent/revoke/` — revoke miniapp consent.
 *
 * The `create-order-payment` / `get-payment-status` routes are the OPPOSITE
 * direction: Boxo calls EataLyft. Those live in
 * `src/app/api/integrations/boxo/order-payments/`, not in this client.
 *
 * Host-app payment callbacks use the configured host credential scheme. Direct
 * Connect and consent use Boxo's partnership-level auth configuration (for
 * example outbound IP allowlisting or request signing). Never log secrets.
 */
import { BOXO_NOT_CONFIGURED, BoxoError } from './boxo.errors';
import type {
  BoxoCompleteOrderRequest,
  BoxoCompleteOrderResponse,
  BoxoConnectRequest,
  BoxoConnectResponse,
} from './boxo.types';
import { loadBoxoConfig } from './boxo.config';

// ── Constants ──
const PLATFORM_PATH = '/api/v1';
const USER_AGENT = 'eatalyft-hostapp/1.0';

/** Basic-auth header value `base64(client_id:secret_key)`. */
function basicAuth(clientId: string, clientSecret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64')}`;
}

export interface BoxoRequestOptions {
  method?: 'GET' | 'POST' | 'PUT';
  body?: unknown;
  query?: Record<string, string>;
  /** Correlation id forwarded to Boxo for traceability. */
  correlationId?: string;
  /** Override the configured host credential header for partnership-auth endpoints. */
  auth?: boolean;
}

export class BoxoPlatformClient {
  private readonly base: string;
  private readonly clientId: string;
  private readonly clientSecret: string;

  constructor(cfg = loadBoxoConfig()) {
    if (!cfg) throw BOXO_NOT_CONFIGURED;
    this.base = cfg.platformUrl + PLATFORM_PATH;
    this.clientId = cfg.clientId;
    this.clientSecret = cfg.clientSecret;
  }

  async request<T>(path: string, opts: BoxoRequestOptions = {}): Promise<T> {
    const url = new URL(this.base + path);
    if (opts.query) {
      for (const [k, v] of Object.entries(opts.query)) url.searchParams.set(k, v);
    }
    const res = await fetch(url.toString(), {
      method: opts.method ?? 'POST',
      headers: {
        'User-Agent': USER_AGENT,
        ...(opts.auth === false ? {} : { Authorization: basicAuth(this.clientId, this.clientSecret) }),
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(opts.correlationId ? { 'x-correlation-id': opts.correlationId } : {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      // Platform calls can be slow; bound + idempotent so we never hang a checkout.
      next: { revalidate: 0 },
      signal: AbortSignal.timeout(15_000),
    });

    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = { raw: text };
    }

    if (!res.ok) {
      throw new BoxoError(
        `Boxo platform ${res.status} on ${opts.method ?? 'POST'} ${path}`,
        (parsed as { error_code?: string })?.error_code ?? 'BOXO_API_ERROR',
        res.status,
        parsed,
      );
    }
    return parsed as T;
  }

  /**
   * `POST /api/v1/orders/complete-order/` — host→platform.
   * Tells Boxo the final status so it can relay it to the miniapp backend.
   */
  async completeOrder(body: BoxoCompleteOrderRequest): Promise<BoxoCompleteOrderResponse> {
    return this.request('/orders/complete-order/', { body });
  }

  /** `POST /api/v1/connect/` — identity handoff (host already knows user). */
  async connect(request: BoxoConnectRequest): Promise<BoxoConnectResponse> {
    // The Direct Connect reference schema names this field "user_data", while
    // one published example uses "user". Default to the schema; allow the
    // Boxo sandbox-confirmed variant to be selected without changing code.
    const userField = process.env.BOXO_CONNECT_USER_FIELD?.trim().toLowerCase() === 'user'
      ? 'user'
      : 'user_data';
    const body = userField === 'user'
      ? { client_id: request.client_id, app_id: request.app_id, user: request.user_data }
      : request;
    // Direct Connect uses partnership-level IP allowlisting or request signing,
    // not the Host App Basic-auth header used by the inbound payment callbacks.
    return this.request('/connect/', { method: 'POST', body, auth: false });
  }

  /** Check the platform's consent state for a host user and miniapp. */
  async getConsent(params: { appId: string; userReference: string }): Promise<{ is_consented: boolean }> {
    return this.request('/accounts/consent/get_consent/', {
      method: 'GET',
      auth: false,
      query: {
        client_id: this.clientId,
        app_id: params.appId,
        user_reference: params.userReference,
      },
    });
  }

  /** Revoke a user's consent for a miniapp on the Boxo platform. */
  async revokeConsent(params: { appId: string; userReference: string }): Promise<{ status: string }> {
    return this.request('/accounts/consent/revoke/', {
      method: 'POST',
      auth: false,
      query: {
        client_id: this.clientId,
        app_id: params.appId,
        user_reference: params.userReference,
      },
    });
  }

  /**
   * `POST /api/v1/esim/activate/` — provision an eSIM after the host's payment
   * provider confirms the charge. Returns the ICCID (masked in logs).
   */
  async activateEsim(params: {
    appId: string;
    clientId: string;
    orderPaymentId: string;
    hostappUserId: string;
    amount: number;
    currency: string;
    providerRef: string;
  }): Promise<{ ok: boolean; iccid?: string; error?: string }> {
    try {
      const res = await this.request('/esim/activate/', {
        method: 'POST',
        body: {
          app_id: params.appId,
          client_id: params.clientId,
          order_payment_id: params.orderPaymentId,
          hostapp_user_id: params.hostappUserId,
          amount: params.amount,
          currency: params.currency,
          provider_ref: params.providerRef,
        },
      });
      const body = res as { ok?: boolean; iccid?: string; error?: string };
      return { ok: body.ok !== false, iccid: body.iccid, error: body.error };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
}

/** Convenience that fails fast with the canonical 503 when unconfigured. */
export function boxoClient(): BoxoPlatformClient {
  return new BoxoPlatformClient();
}
