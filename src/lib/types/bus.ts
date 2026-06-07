import type { Timestamp } from '@firebase/firestore';

export type TripStatus = 'scheduled' | 'boarding' | 'departed' | 'completed' | 'cancelled';
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'refunded';
export type PaymentMethod = 'wallet' | 'momopay';
export type SeatStatus = 'available' | 'booked' | 'reserved' | 'blocked';
export type UserRole = 'customer' | 'sub_agent' | 'manager' | 'admin';

export interface BusSeat {
  seatNumber: string;
  status: SeatStatus;
  bookedBy?: string;
  bookingId?: string;
  bookedAt?: Timestamp;
  bookedByRole?: UserRole;
  bookedByName?: string;
  price: number;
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
