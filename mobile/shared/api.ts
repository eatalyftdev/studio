import { auth } from './firebase';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://eatalyft.cm';

/**
 * Structured API error: carries the backend's error code (e.g.
 * 'INSUFFICIENT_FUNDS') plus a user-friendly message, so callers can branch
 * on `err.code` and always show a readable message.
 */
export class ApiError extends Error {
  constructor(
    public readonly code: string | undefined,
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** User-friendly messages for known payment error codes (mirrors PAYMENT_ERROR_MESSAGES in src/lib/payment.ts). */
const PAYMENT_ERROR_MESSAGES: Record<string, string> = {
  INSUFFICIENT_FUNDS: 'Payment failed: insufficient balance. Please top up your mobile money account.',
  USER_CANCELLED: 'Payment cancelled. You can try again or use a different payment method.',
  NETWORK_ERROR: 'Network error. Please check your connection and try again.',
  MICROSERVICE_ERROR: 'Payment could not be processed. Please try again later.',
  AUTH_ERROR: 'Session expired. Please sign in again and retry.',
  INVALID_PHONE: 'Invalid phone number. Please verify the number and try again.',
  TIMEOUT: 'Payment timed out. The USSD session may have expired — please try again.',
  DUPLICATE_PAYMENT: 'This payment was already settled successfully.',
  UNKNOWN: 'An unexpected error occurred. Please try again.',
  FORBIDDEN: "You don't have permission to make this payment.",
  INTERNAL_ERROR: 'Something went wrong on our end. Please try again.',
};

async function getAuthHeader(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  const token = await user.getIdToken();
  return `Bearer ${token}`;
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const authHeader = await getAuthHeader();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (authHeader) headers['Authorization'] = authHeader;

  // Retry transport-level failures only (no response). App errors (4xx/5xx
  // with a body) return immediately — never replay a charge twice.
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= 2; attempt++) {
    try {
      const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        // The backend returns { error: '<CODE>' } on payment failures — preserve the
        // code and surface a friendly message instead of the raw string.
        const code: string | undefined = err?.error || err?.reason || err?.code;
        const message =
          (code && PAYMENT_ERROR_MESSAGES[code]) ||
          err?.message ||
          code ||
          `HTTP ${res.status}`;
        throw new ApiError(code, message, res.status);
      }
      return res.json() as Promise<T>;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      lastErr = e;
      await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Network error. Please check your connection and try again.');
}

export const api = {
  get: <T>(path: string) => request<T>(path, { method: 'GET' }),
  post: <T>(path: string, body: object) =>
    request<T>(path, { method: 'POST', body: JSON.stringify(body) }),
  put: <T>(path: string, body: object) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};

// ── Ride APIs ──────────────────────────────────────────────────────────────
export const rideApi = {
  request: (body: {
    pickupAddress: string;
    dropoffAddress: string;
    pickupCoords: { lat: number; lng: number };
    dropoffCoords: { lat: number; lng: number };
    serviceClass: string;
    paymentMethod: string;
    fare: number;
  }) => api.post<{ rideId: string }>('/api/rides/request', body),

  accept: (rideId: string) =>
    api.post<{ success: boolean }>('/api/rides/accept', { rideId }),

  start: (rideId: string) =>
    api.post<{ success: boolean }>('/api/rides/start', { rideId }),

  arrived: (rideId: string) =>
    api.post<{ success: boolean }>('/api/rides/arrived', { rideId }),

  complete: (rideId: string) =>
    api.post<{ success: boolean }>('/api/rides/complete', { rideId }),

  cancel: (rideId: string, reason?: string) =>
    api.post<{ success: boolean }>('/api/rides/cancel', { rideId, reason }),

  fetch: (rideId: string) =>
    api.post<{ ride: any }>('/api/rides/fetch', { rideId }),
};

// ── Food APIs ──────────────────────────────────────────────────────────────
export const foodApi = {
  createOrder: (body: {
    userId: string;
    vendorId: string;
    items: { id: string; name: string; price: number; quantity: number }[];
    totalAmount: number;
    deliveryFee: number;
    deliveryAddress: string;
  }) => api.post<{ orderId: string }>('/api/services/food/create', body),

  fetchOrder: (orderId: string) =>
    api.post<{ order: any }>('/api/services/food/fetch', { orderId }),

  vendorReady: (orderId: string) =>
    api.post<{ success: boolean }>('/api/services/food/vendor-ready', { orderId }),

  complete: (orderId: string) =>
    api.post<{ success: boolean }>('/api/services/food/complete', { orderId }),

  adminAssign: (orderId: string, agentId: string) =>
    api.post<{ success: boolean }>('/api/services/food/admin-assign', { orderId, agentId }),
};

// ── Parcel APIs ─────────────────────────────────────────────────────────────
export const parcelApi = {
  create: (body: {
    userId: string;
    pickupAddress: string;
    dropoffAddress: string;
    parcelDescription: string;
    weight?: number;
    paymentMethod: string;
    fee: number;
  }) => api.post<{ parcelId: string }>('/api/services/parcel/create', body),

  complete: (parcelId: string) =>
    api.post<{ success: boolean }>('/api/services/parcel/complete', { parcelId }),

  adminAssign: (parcelId: string, agentId: string) =>
    api.post<{ success: boolean }>('/api/services/parcel/admin-assign', { parcelId, agentId }),
};

// ── Payment APIs ─────────────────────────────────────────────────────────────
export const paymentApi = {
  initiate: (body: {
    paymentRequestId: string;
    phoneNumber: string;
    service: 'MTN' | 'ORANGE';
  }) =>
    api.post<{
      success: boolean;
      status?: string;
      trxID?: string;
      reference?: string;
      transactionId?: string;
    }>('/api/payments/initiate', body),

  status: (paymentRequestId: string) =>
    api.post<{ status: string }>('/api/payments/status', { paymentRequestId }),
};

// ── Services (missions) ──────────────────────────────────────────────────────
export const servicesApi = {
  create: (body: {
    userId: string;
    serviceType: string;
    description: string;
    address: string;
    scheduledAt?: string;
    paymentMethod: string;
    fee: number;
  }) => api.post<{ missionId: string }>('/api/services/create', body),

  complete: (missionId: string, type: string) =>
    api.post<{ success: boolean }>('/api/services/complete', { missionId, type }),

  assign: (missionId: string, providerId: string, type: string) =>
    api.post<{ success: boolean }>('/api/services/assign', { missionId, providerId, type }),
};
