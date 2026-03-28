import { auth } from './firebase';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'https://eatalyft.cm';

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

  const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(err.error || err.message || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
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
    api.post<{ success: boolean; transactionId?: string }>(
      '/api/payments/initiate',
      body
    ),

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
