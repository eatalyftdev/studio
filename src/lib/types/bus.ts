import type { Timestamp } from '@firebase/firestore';

export type TripStatus = 'scheduled' | 'boarding' | 'departed' | 'completed' | 'cancelled';
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'refunded';
export type PaymentMethod = 'wallet' | 'momopay';
export type SeatStatus = 'available' | 'booked' | 'reserved' | 'blocked' | 'selected';
export type UserRole = 'customer' | 'sub_agent' | 'manager' | 'admin';
export type SeatType = 'standard' | 'sleeper' | 'female_quota' | 'admin_lock' | 'driver';
export type BusClass = 'classic' | '75' | 'vip' | '65' | '50' | '30' | '18' | string;

export interface BusSeat {
  seatNumber: string;
  status: SeatStatus;
  seatType: SeatType;
  deck: 'lower' | 'upper';
  bookedBy?: string;
  bookingId?: string;
  bookedAt?: Timestamp;
  bookedByRole?: string;
  bookedByName?: string;
  price: number;
  row?: number;
  position?: number;
  x?: number;
  y?: number;
}

export interface BusTrip {
  id: string;
  busCompany: string;
  busNumber: string;
  from: string;
  to: string;
  departureDate: string;
  departureTime: string;
  arrivalTime: string;
  totalSeats: number;
  availableSeats: number;
  seats: BusSeat[];
  baseFare: number;
  status: TripStatus;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  amenities?: string[];
  busType?: string;
  imageUrl?: string;
  decks?: ('lower' | 'upper')[];
  stations?: BusStation[];
  stationId?: string;
  stationName?: string;
  stationLocation?: string;
  isPeak?: boolean;
}

export interface BusStation {
  id: string;
  name: string;
  location: string;
  address: string;
  type: 'boarding' | 'dropping' | 'both';
  departureTime?: string;
  arrivalTime?: string;
}

export interface BusBooking {
  id: string;
  tripId: string;
  userId: string;
  bookedBy: string;
  bookedByRole: UserRole;
  bookedByName: string;
  passengerName: string;
  passengerPhone: string;
  passengerEmail?: string;
  seatNumbers: string[];
  numberOfSeats: number;
  farePerSeat: number;
  totalFare: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  paymentReference?: string;
  bookingStatus: BookingStatus;
  ticketCode: string;
  from: string;
  to: string;
  departureDate: string;
  departureTime: string;
  busCompany: string;
  busNumber: string;
  busType?: string;
  bookedAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserWallet {
  userId: string;
  balance: number;
  currency: 'XAF';
  updatedAt: Timestamp;
}
