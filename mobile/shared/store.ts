import { create } from 'zustand';
import { UserProfile, Ride, FoodOrder, Parcel, Wallet, Notification, CartItem, MenuItem } from './types';

// ── Auth Store ───────────────────────────────────────────────────────────────
interface AuthState {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  setUser: (user: UserProfile | null) => void;
  setLoading: (loading: boolean) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: true,
  isAuthenticated: false,
  setUser: (user) => set({ user, isAuthenticated: !!user, isLoading: false }),
  setLoading: (isLoading) => set({ isLoading }),
  logout: () => set({ user: null, isAuthenticated: false }),
}));

// ── Ride Store ───────────────────────────────────────────────────────────────
interface RideState {
  activeRide: Ride | null;
  rideHistory: Ride[];
  pickupAddress: string;
  dropoffAddress: string;
  pickupCoords: { lat: number; lng: number } | null;
  dropoffCoords: { lat: number; lng: number } | null;
  selectedClass: string;
  estimatedFare: number;
  setActiveRide: (ride: Ride | null) => void;
  setRideHistory: (rides: Ride[]) => void;
  setPickup: (address: string, coords: { lat: number; lng: number }) => void;
  setDropoff: (address: string, coords: { lat: number; lng: number }) => void;
  setSelectedClass: (cls: string) => void;
  setEstimatedFare: (fare: number) => void;
  clearBooking: () => void;
}

export const useRideStore = create<RideState>((set) => ({
  activeRide: null,
  rideHistory: [],
  pickupAddress: '',
  dropoffAddress: '',
  pickupCoords: null,
  dropoffCoords: null,
  selectedClass: 'EataLyft',
  estimatedFare: 0,
  setActiveRide: (activeRide) => set({ activeRide }),
  setRideHistory: (rideHistory) => set({ rideHistory }),
  setPickup: (pickupAddress, pickupCoords) => set({ pickupAddress, pickupCoords }),
  setDropoff: (dropoffAddress, dropoffCoords) => set({ dropoffAddress, dropoffCoords }),
  setSelectedClass: (selectedClass) => set({ selectedClass }),
  setEstimatedFare: (estimatedFare) => set({ estimatedFare }),
  clearBooking: () => set({ pickupAddress: '', dropoffAddress: '', pickupCoords: null, dropoffCoords: null, estimatedFare: 0 }),
}));

// ── Cart Store (Food) ────────────────────────────────────────────────────────
interface CartState {
  items: CartItem[];
  vendorId: string | null;
  vendorName: string | null;
  deliveryAddress: string;
  addItem: (item: MenuItem, vendorId: string, vendorName: string) => void;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  setDeliveryAddress: (address: string) => void;
  total: () => number;
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  vendorId: null,
  vendorName: null,
  deliveryAddress: '',
  addItem: (item, vendorId, vendorName) => {
    const existing = get().items;
    if (get().vendorId && get().vendorId !== vendorId) {
      set({ items: [{ ...item, vendorId, quantity: 1 }], vendorId, vendorName });
      return;
    }
    const found = existing.find((i) => i.id === item.id);
    if (found) {
      set({ items: existing.map((i) => i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i) });
    } else {
      set({ items: [...existing, { ...item, vendorId, quantity: 1 }], vendorId, vendorName });
    }
  },
  removeItem: (itemId) => set({ items: get().items.filter((i) => i.id !== itemId) }),
  updateQuantity: (itemId, quantity) => {
    if (quantity <= 0) {
      set({ items: get().items.filter((i) => i.id !== itemId) });
    } else {
      set({ items: get().items.map((i) => i.id === itemId ? { ...i, quantity } : i) });
    }
  },
  clearCart: () => set({ items: [], vendorId: null, vendorName: null }),
  setDeliveryAddress: (deliveryAddress) => set({ deliveryAddress }),
  total: () => get().items.reduce((sum, i) => sum + i.price * i.quantity, 0),
}));

// ── Order Store ──────────────────────────────────────────────────────────────
interface OrderState {
  activeOrder: FoodOrder | null;
  orderHistory: FoodOrder[];
  pendingOrders: FoodOrder[];
  setActiveOrder: (order: FoodOrder | null) => void;
  setOrderHistory: (orders: FoodOrder[]) => void;
  setPendingOrders: (orders: FoodOrder[]) => void;
  updateOrderStatus: (orderId: string, status: FoodOrder['status']) => void;
}

export const useOrderStore = create<OrderState>((set, get) => ({
  activeOrder: null,
  orderHistory: [],
  pendingOrders: [],
  setActiveOrder: (activeOrder) => set({ activeOrder }),
  setOrderHistory: (orderHistory) => set({ orderHistory }),
  setPendingOrders: (pendingOrders) => set({ pendingOrders }),
  updateOrderStatus: (orderId, status) => {
    const pending = get().pendingOrders.map((o) => o.id === orderId ? { ...o, status } : o);
    set({ pendingOrders: pending });
    if (get().activeOrder?.id === orderId) {
      set({ activeOrder: { ...get().activeOrder!, status } });
    }
  },
}));

// ── Wallet Store ─────────────────────────────────────────────────────────────
interface WalletState {
  wallet: Wallet | null;
  setWallet: (wallet: Wallet | null) => void;
  updateBalance: (balance: number) => void;
}

export const useWalletStore = create<WalletState>((set, get) => ({
  wallet: null,
  setWallet: (wallet) => set({ wallet }),
  updateBalance: (balance) => {
    if (get().wallet) set({ wallet: { ...get().wallet!, balance } });
  },
}));

// ── Notifications Store ──────────────────────────────────────────────────────
interface NotificationState {
  notifications: Notification[];
  unreadCount: number;
  addNotification: (n: Notification) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  setNotifications: (notifications: Notification[]) => void;
}

export const useNotificationStore = create<NotificationState>((set, get) => ({
  notifications: [],
  unreadCount: 0,
  addNotification: (n) => {
    const notifications = [n, ...get().notifications];
    set({ notifications, unreadCount: notifications.filter((x) => !x.read).length });
  },
  markRead: (id) => {
    const notifications = get().notifications.map((n) => n.id === id ? { ...n, read: true } : n);
    set({ notifications, unreadCount: notifications.filter((n) => !n.read).length });
  },
  markAllRead: () => set({ notifications: get().notifications.map((n) => ({ ...n, read: true })), unreadCount: 0 }),
  setNotifications: (notifications) => set({ notifications, unreadCount: notifications.filter((n) => !n.read).length }),
}));

// ── Driver Store ─────────────────────────────────────────────────────────────
interface DriverState {
  isOnline: boolean;
  activeRideRequest: Ride | null;
  currentLocation: { lat: number; lng: number } | null;
  setOnline: (online: boolean) => void;
  setRideRequest: (ride: Ride | null) => void;
  setCurrentLocation: (coords: { lat: number; lng: number }) => void;
}

export const useDriverStore = create<DriverState>((set) => ({
  isOnline: false,
  activeRideRequest: null,
  currentLocation: null,
  setOnline: (isOnline) => set({ isOnline }),
  setRideRequest: (activeRideRequest) => set({ activeRideRequest }),
  setCurrentLocation: (currentLocation) => set({ currentLocation }),
}));

// ── Agent Store ───────────────────────────────────────────────────────────────
type ActiveDelivery =
  | { type: 'food'; data: FoodOrder }
  | { type: 'parcel'; data: Parcel }
  | null;

interface AgentState {
  isOnline: boolean;
  activeDelivery: ActiveDelivery;
  todayCount: number;
  todayEarnings: number;
  pendingCount: number;
  setOnline: (online: boolean) => void;
  setActiveDelivery: (delivery: ActiveDelivery) => void;
  setTodayCount: (count: number) => void;
  setTodayEarnings: (earnings: number) => void;
  setPendingCount: (count: number) => void;
  incrementTodayCount: () => void;
  addEarnings: (amount: number) => void;
}

export const useAgentStore = create<AgentState>((set, get) => ({
  isOnline: false,
  activeDelivery: null,
  todayCount: 0,
  todayEarnings: 0,
  pendingCount: 0,
  setOnline: (isOnline) => set({ isOnline }),
  setActiveDelivery: (activeDelivery) => set({ activeDelivery }),
  setTodayCount: (todayCount) => set({ todayCount }),
  setTodayEarnings: (todayEarnings) => set({ todayEarnings }),
  setPendingCount: (pendingCount) => set({ pendingCount }),
  incrementTodayCount: () => set({ todayCount: get().todayCount + 1 }),
  addEarnings: (amount) => set({ todayEarnings: get().todayEarnings + amount }),
}));
