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
    public readonly status: number,
    public readonly details?: unknown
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
  // Never automatically replay a mutation: a transport failure can happen
  // after the server has committed a financial operation. Mutations require
  // explicit idempotency and reconciliation at the endpoint, not blind retry.
  const retryable = (options.method || 'GET').toUpperCase() === 'GET';
  const maxAttempts = retryable ? 3 : 1;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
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
        throw new ApiError(code, message, res.status, err);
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

// ── Maviance Smobilpay Payment APIs ────────────────────────────────────────────
export const mavianceApi = {
  // Get supported countries and operators
  getCountries: () =>
    api.get<{
      countries: Array<{
        code: string;
        name: string;
        currency: string;
        dialCode: string;
        flag: string;
        operators: Array<{
          code: string;
          name: string;
          minAmountMinor: number;
          maxAmountMinor: number;
          feeRate: number;
          feeDisplay: string;
          minAmountDisplay: string;
          maxAmountDisplay: string;
        }>;
        minAmountMinor: number;
        maxAmountMinor: number;
        feeRate: number;
        feeDisplay: string;
      }>;
      defaultCountry: string;
      baseCurrency: string;
    }>('/api/payments/maviance/countries'),

  // Verify subscriber phone and service availability
  verifySubscriber: (body: {
    country: string;
    operator: 'MTN' | 'ORANGE' | 'MOOV';
    phone: string;
    direction: 'deposit' | 'withdrawal';
  }) =>
    api.post<{
      valid: boolean;
      normalizedPhone: string;
      operator: string;
      country: string;
      serviceId: string;
      payItemId: string;
      minAmountMinor: number;
      maxAmountMinor: number;
      feeRate: number;
      operatorName: string;
      direction: 'deposit' | 'withdrawal';
    }>('/api/payments/maviance/verify', body),

  // Initiate deposit (Cash-In)
  deposit: (body: {
    phone: string;
    amountMinor: number;
    operator: 'MTN' | 'ORANGE' | 'MOOV';
    country?: 'CM';
    callbackUrl?: string;
    reference?: string;
    metadata?: Record<string, unknown>;
  }) =>
    api.post<{
      transactionId: string;
      ptn: string;
      status: 'pending' | 'processing' | 'completed' | 'failed';
      redirectUrl?: string;
      statusUrl: string;
      amountMinor: number;
      operator: string;
      country: string;
    }>('/api/payments/maviance/deposit', body),

  // Initiate withdrawal (Cash-Out)
  withdraw: (body: {
    phone: string;
    amountMinor: number;
    operator: 'MTN' | 'ORANGE' | 'MOOV';
    country?: 'CM';
    callbackUrl?: string;
    reference?: string;
    metadata?: Record<string, unknown>;
    pin: string;
  }) =>
    api.post<{
      transactionId: string;
      ptn: string;
      status: 'pending' | 'processing' | 'completed' | 'failed';
      amountMinor: number;
      operator: string;
      country: string;
    }>('/api/payments/maviance/withdraw', body),

  // Check transaction status
  status: (transactionIdOrPtn: string) =>
    api.get<{
      transactionId: string;
      ptn: string;
      status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired';
      amountMinor: number;
      feeMinor: number;
      netAmountMinor: number;
      completedAt?: string;
      metadata?: Record<string, unknown>;
    }>(`/api/payments/maviance/status?${new URLSearchParams({ transactionId: transactionIdOrPtn }).toString()}`),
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

// ── Wallet & Ledger APIs ─────────────────────────────────────────────────────
export const walletApi = {
  // Get wallet balance and info
  getWallet: () =>
    api.get<{
      walletId: string;
      balanceMinor: number;
      currency: string;
      availableBalanceMinor: number;
      totalEarnedMinor: number;
      status: 'active' | 'frozen' | 'closed';
      kycStatus: 'pending' | 'verified' | 'rejected';
    }>('/api/data/wallet'),

  // Get wallet transaction history
  getHistory: (params?: { limit?: number; offset?: number; type?: string }) =>
    api.get<{
      transactions: Array<{
        id: string;
        type: 'credit' | 'debit';
        amountMinor: number;
        currency: string;
        description: string;
        reference: string;
        status: 'pending' | 'completed' | 'failed';
        createdAt: string;
        metadata?: Record<string, unknown>;
      }>;
      total: number;
    }>(`/api/ledger/history?${new URLSearchParams(params as any).toString()}`),

  // Send money (P2P)
  send: (body: {
    recipientPhone: string;
    amountMinor: number;
    description?: string;
    pin: string;
  }) =>
    api.post<{
      transactionId: string;
      reference: string;
      status: 'pending' | 'completed' | 'failed';
    }>('/api/wallet/send', body),

  // Convert currency (FX)
  convert: (body: {
    fromCurrency: string;
    toCurrency: string;
    amountMinor: number;
  }) =>
    api.post<{
      quoteId: string;
      fromAmountMinor: number;
      toAmountMinor: number;
      rate: number;
      feeMinor: number;
      expiresAt: string;
    }>('/api/fx/quote', body),

  // Execute FX conversion
  executeConversion: (body: {
    quoteId: string;
    pin: string;
  }) =>
    api.post<{
      transactionId: string;
      fromAmountMinor: number;
      toAmountMinor: number;
      status: 'pending' | 'completed' | 'failed';
    }>('/api/fx/execute', body),

  // Get FX rates
  getRates: (params?: { from?: string; to?: string }) =>
    api.get<{
      rates: Array<{
        from: string;
        to: string;
        rate: number;
        feeRate: number;
        minAmountMinor: number;
        maxAmountMinor: number;
        updatedAt: string;
      }>;
    }>(`/api/fx/rates?${new URLSearchParams(params as any).toString()}`),
};

// ── Bus Travel APIs ──────────────────────────────────────────────────────────
export const busApi = {
  // Search available bus trips
  searchTrips: (params: {
    from: string;
    to: string;
    date: string;
    passengers?: number;
    operator?: string;
  }) =>
    api.get<{
      trips: Array<{
        id: string;
        tripId: string;
        origin: string;
        destination: string;
        departureAt: string;
        arrivalAt: string;
        durationMinutes: number;
        operator: string;
        operatorName: string;
        busClass: 'VIP' | 'EXECUTIVE' | 'STANDARD';
        totalSeats: number;
        availableSeats: number;
        priceMinor: number;
        currency: string;
        amenities: string[];
        busNumber: string;
        driverName?: string;
      }>;
      total: number;
    }>(`/api/public/trips?${new URLSearchParams(params as any).toString()}`),

  // Get trip details with seat map
  getTrip: (tripId: string) =>
    api.get<{
      trip: {
        id: string;
        tripId: string;
        origin: string;
        destination: string;
        departureAt: string;
        arrivalAt: string;
        operator: string;
        operatorName: string;
        busClass: 'VIP' | 'EXECUTIVE' | 'STANDARD';
        totalSeats: number;
        availableSeats: number;
        priceMinor: number;
        currency: string;
        seats: Array<{
          number: string;
          status: 'available' | 'occupied' | 'selected' | 'reserved';
          deck: 'lower' | 'upper';
          priceMinor?: number;
        }>;
        amenities: string[];
        busNumber: string;
        driverName?: string;
      };
    }>(`/api/public/trips/${tripId}`),

  // Book trip (select seats)
  bookTrip: (body: {
    tripId: string;
    seatNumbers: string[];
    passengerName: string;
    passengerPhone: string;
    subAgentCode?: string;
    paymentMethod: 'wallet' | 'momopay';
    pin?: string; // required for wallet payment
  }) =>
    api.post<{
      bookingId: string;
      transactionId: string;
      ptn: string;
      status: 'pending' | 'confirmed' | 'failed';
      seats: Array<{
        number: string;
        ticketId: string;
        fareMinor: number;
        platformFeeMinor: number;
        totalPaidMinor: number;
      }>;
      totalPaidMinor: number;
    }>('/api/bus/book-trip', body),

  // Get digital ticket/boarding pass
  getTicket: (bookingId: string) =>
    api.get<{
      ticket: {
        id: string;
        bookingId: string;
        tripId: string;
        passengerName: string;
        passengerPhone: string;
        origin: string;
        destination: string;
        departureAt: string;
        arrivalAt: string;
        seatNumber: string;
        busNumber: string;
        busClass: string;
        qrCodeUrl: string;
        qrToken: string;
        status: 'valid' | 'used' | 'cancelled';
        issuedAt: string;
      };
    }>(`/api/tickets/${bookingId}`),
};

// ── Activity & Receipts ──────────────────────────────────────────────────────
export const activityApi = {
  getHistory: (params?: { limit?: number; offset?: number; type?: string; startDate?: string; endDate?: string }) =>
    api.get<{
      transactions: Array<{
        id: string;
        type: 'credit' | 'debit';
        amountMinor: number;
        currency: string;
        description: string;
        reference: string;
        status: 'pending' | 'completed' | 'failed';
        createdAt: string;
        metadata?: Record<string, unknown>;
        receiptUrl?: string;
      }>;
      total: number;
    }>(`/api/ledger/history?${new URLSearchParams(params as any).toString()}`),

  getReceipt: (transactionId: string) =>
    api.get<{
      receipt: {
        id: string;
        transactionId: string;
        type: 'credit' | 'debit';
        amountMinor: number;
        currency: string;
        description: string;
        reference: string;
        status: 'completed';
        createdAt: string;
        completedAt: string;
        metadata: Record<string, unknown>;
        pdfUrl: string;
      };
    }>(`/api/receipt/${transactionId}`),
};

// ── Auth & Security ──────────────────────────────────────────────────────────
export const authApi = {
  // Safe PIN operations
  setPin: (body: { pin: string; confirmPin: string }) =>
    api.post<{ success: boolean }>('/api/user/security/pin', { ...body, action: 'set' }),

  changePin: (body: { currentPin: string; newPin: string; confirmPin: string }) =>
    api.post<{ success: boolean }>('/api/user/security/pin', { ...body, action: 'change' }),

  verifyPin: (pin: string) =>
    api.post<{ valid: boolean }>('/api/user/security/pin', { action: 'verify', pin }),

  // Biometric authentication
  setupBiometric: (body: { type: 'fingerprint' | 'face'; publicKey: string }) =>
    api.post<{ success: boolean }>('/api/user/security/biometric', { ...body, action: 'setup' }),

  verifyBiometric: (body: { type: 'fingerprint' | 'face'; signature: string; challenge: string }) =>
    api.post<{ valid: boolean; token?: string }>('/api/user/security/biometric', { ...body, action: 'verify' }),

  // Session management
  getSession: () =>
    api.get<{
      user: {
        uid: string;
        email: string;
        displayName: string;
        phoneNumber: string;
        role: string;
        walletId: string;
      };
      session: {
        accessToken: string;
        refreshToken: string;
        expiresAt: string;
      };
    }>('/api/auth/session'),

  refreshSession: () =>
    api.post<{
      accessToken: string;
      refreshToken: string;
      expiresAt: string;
    }>('/api/auth/refresh', {}),

  logout: () =>
    api.post<{ success: boolean }>('/api/auth/logout', {}),
};

// ── Boxo Mini-Apps ───────────────────────────────────────────────────────────
export const boxoApi = {
  // Connect to Boxo
  connect: (body: { appId: string; redirectUrl?: string }) =>
    api.post<{
      connectUrl: string;
      sessionId: string;
    }>('/api/boxo/connect', body),

  // Create service order
  createOrder: (body: {
    sessionId: string;
    appId: string;
    productId: string;
    quantity: number;
    metadata?: Record<string, unknown>;
  }) =>
    api.post<{
      orderId: string;
      status: 'pending' | 'processing' | 'completed' | 'failed';
      paymentUrl?: string;
    }>('/api/boxo/service-orders', body),

  // Pay for service order
  payOrder: (body: {
    orderId: string;
    paymentMethod: 'wallet' | 'maviance';
    pin?: string;
  }) =>
    api.post<{
      success: boolean;
      transactionId: string;
      status: 'completed' | 'failed';
    }>('/api/boxo/service-orders/pay', body),

  // Get order status
  getOrder: (orderId: string) =>
    api.get<{
      order: {
        id: string;
        appId: string;
        productId: string;
        quantity: number;
        status: 'pending' | 'processing' | 'completed' | 'failed';
        amountMinor: number;
        currency: string;
        metadata: Record<string, unknown>;
        createdAt: string;
        completedAt?: string;
      };
    }>(`/api/boxo/service-orders/${orderId}`),
};
