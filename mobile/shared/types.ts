export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phoneNumber?: string;
  photoURL?: string;
  role: 'user' | 'driver' | 'vendor' | 'shop' | 'agent' | 'handyman' | 'nanny';
  fcmTokens?: string[];
  walletBalance?: number;
  createdAt?: any;
}

export interface Coords {
  lat: number;
  lng: number;
}

export interface Ride {
  id: string;
  userId: string;
  driverId?: string;
  driverName?: string;
  driverRating?: number;
  driverPhone?: string;
  vehiclePlate?: string;
  status:
    | 'pending'
    | 'searching'
    | 'accepted'
    | 'driver_arrived'
    | 'in_progress'
    | 'completed'
    | 'cancelled';
  pickupAddress: string;
  dropoffAddress: string;
  pickupCoords: Coords;
  dropoffCoords: Coords;
  serviceClass: 'moto' | 'car' | 'vip';
  fare: number;
  paymentMethod: string;
  createdAt: any;
  driverLocation?: Coords;
  _distanceKm?: number;
}

export interface DriverRequest {
  id: string;
  rideId: string;
  driverId: string;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt: any;
}

export interface FoodOrder {
  id: string;
  userId: string;
  vendorId: string;
  agentId?: string;
  items: OrderItem[];
  totalAmount: number;
  deliveryFee: number;
  deliveryAddress: string;
  status:
    | 'pending'
    | 'preparing'
    | 'ready'
    | 'out_for_delivery'
    | 'delivered'
    | 'cancelled';
  paymentStatus: 'pending' | 'paid' | 'failed';
  createdAt: any;
}

export interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl?: string;
}

export interface Parcel {
  id: string;
  userId: string;
  agentId?: string;
  pickupAddress: string;
  dropoffAddress: string;
  parcelDescription: string;
  weight?: number;
  fee: number;
  paymentMethod: string;
  status:
    | 'pending'
    | 'assigned'
    | 'picked_up'
    | 'in_transit'
    | 'delivered'
    | 'cancelled';
  paymentStatus: 'pending' | 'paid' | 'failed';
  createdAt: any;
}

export interface Restaurant {
  id: string;
  name: string;
  photoUrl?: string;
  logo?: string;
  cuisine?: string;
  category?: string;
  rating?: number;
  totalReviews?: number;
  deliveryFee: number;
  minOrder?: number;
  estimatedTime?: string;
  isOpen: boolean;
  address?: string;
  coords?: { lat: number; lng: number };
  description?: string;
}

export interface MenuItem {
  id: string;
  vendorId: string;
  name: string;
  description?: string;
  price: number;
  category?: string;
  imageUrl?: string;
  isAvailable: boolean;
}

export interface Transaction {
  reference?: string;
  id: string;
  userId: string;
  type: 'credit' | 'debit';
  amount: number;
  description: string;
  service?: string;
  status: 'pending' | 'completed' | 'failed';
  createdAt: any;
}

export interface Wallet {
  userId: string;
  balance: number;
  currency: string;
  updatedAt: any;
}

export interface Mission {
  id: string;
  userId: string;
  providerId?: string;
  serviceType: 'handyman' | 'nanny' | string;
  description: string;
  address: string;
  scheduledAt?: any;
  fee: number;
  paymentMethod: string;
  paymentStatus: 'pending' | 'paid' | 'failed';
  status: 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
  createdAt: any;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: string;
  read: boolean;
  data?: Record<string, any>;
  createdAt: any;
}

export interface BusTrip {
  id: string;
  agencyId: string;
  origin: string;
  destination: string;
  departureTime: any;
  arrivalTime?: any;
  price: number;
  seatsAvailable: number;
  amenities?: string[];
}

export interface CartItem extends OrderItem {
  vendorId: string;
}

export type HotelCategory = 'hotel' | 'guesthouse' | 'motel' | 'resort' | 'lodge' | 'apartment';

export interface Hotel {
  id: string;
  ownerId?: string;
  name: string;
  address: string;
  city?: string;
  category: HotelCategory | string;
  rating?: number;
  isVerified?: boolean;
  status?: 'active' | 'pending' | 'suspended';
  location?: { latitude: number; longitude: number };
  photoUrl?: string;
  photos?: string[];
  pricePerNight?: number;
  currency?: string;
  amenities?: string[];
  description?: string;
  phone?: string;
  email?: string;
  cancellationPolicy?: string;
  checkInTime?: string;
  checkOutTime?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Room {
  id: string;
  hotelId: string;
  name: string;
  type?: string;
  pricePerNight: number;
  capacity?: number;
  bedType?: string;
  amenities?: string[];
  photos?: string[];
  isAvailable?: boolean;
  totalUnits?: number;
}

export interface HotelBooking {
  id: string;
  userId: string;
  hotelId: string;
  hotelName?: string;
  roomId?: string;
  roomName?: string;
  checkIn: any;
  checkOut: any;
  guests: number;
  nights: number;
  totalAmount: number;
  paymentMethod?: string;
  paymentStatus?: 'pending' | 'paid' | 'failed';
  status: 'pending' | 'confirmed' | 'checked_in' | 'completed' | 'cancelled';
  notes?: string;
  createdAt: any;
}

// ── Shop types ────────────────────────────────────────────────────────────────
export interface ShopProduct {
  id: string;
  shopId: string;
  name: string;
  description?: string;
  price: number;
  category?: string;
  imageUrl?: string;
  stock: number;
  isAvailable: boolean;
  createdAt?: any;
}

export interface ShopOrder {
  id: string;
  shopId: string;
  userId: string;
  items: ShopOrderItem[];
  totalAmount: number;
  status: 'pending' | 'confirmed' | 'packed' | 'out_for_delivery' | 'delivered' | 'cancelled';
  deliveryAddress: string;
  createdAt: any;
}

export interface ShopOrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}


export type TransactionType = 'topup' | 'transfer' | 'payment' | 'refund' | 'withdrawal' | string;

export interface Contact {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  avatar?: string;
  memberId?: string;
  isFavorite?: boolean;
  color?: string;
}
