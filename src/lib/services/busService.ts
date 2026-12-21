'use client';

import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
  runTransaction,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore';
import type { Unsubscribe, Timestamp, Firestore } from '@firebase/firestore';
import { BusTrip, BusBooking, PaymentMethod } from '@/lib/types/bus';
import { nanoid } from 'nanoid';

function generateTicketCode(): string {
  return `EL-BUS-${nanoid(10).toUpperCase()}`;
}

export async function getUpcomingTrips(
  db: Firestore,
  from?: string,
  to?: string
): Promise<BusTrip[]> {
  const today = new Date().toISOString().split('T')[0];
  const q = query(
    collection(db, 'busTrips'),
    where('status', 'in', ['scheduled', 'boarding']),
    where('departureDate', '>=', today),
    orderBy('departureDate', 'asc'),
    orderBy('departureTime', 'asc')
  );
  const snap = await getDocs(q);
  let trips = snap.docs.map((d) => ({ ...(d.data() as Omit<BusTrip, 'id'>), id: d.id }));

  if (from) {
    trips = trips.filter((t) =>
      (t.from ?? '').toLowerCase().includes(from.toLowerCase())
    );
  }
  if (to) {
    trips = trips.filter((t) =>
      (t.to ?? '').toLowerCase().includes(to.toLowerCase())
    );
  }
  return trips;
}

export function subscribeTripSeats(
  db: Firestore,
  tripId: string,
  callback: (trip: BusTrip) => void
): Unsubscribe {
  // The booking API and agency desk write to the canonical `trips`
  // collection. Subscribe to that same document so web seats reflect agency
  // sales and online reservations from the same Firestore stream.
  return onSnapshot(doc(db, 'trips', tripId), (snap) => {
    if (!snap.exists()) return;
    const raw = snap.data() as Record<string, any>;
    const booked = new Set<string>(Array.isArray(raw.bookedSeats) ? raw.bookedSeats : []);
    const pending = new Set<string>(Array.isArray(raw.pendingSeats) ? raw.pendingSeats : []);
    const configuredSeats = Array.isArray(raw.seats) ? raw.seats : [];
    const totalSeats = Number(raw.totalSeats ?? configuredSeats.length ?? 0);
    const generatedSeats = configuredSeats.length ? configuredSeats : Array.from({ length: totalSeats }, (_, i) => ({
      seatNumber: `S${i + 1}`, seatType: 'standard', deck: 'lower', row: Math.floor(i / 4), position: i % 4,
    }));
    const seats = generatedSeats.map((seat: any) => ({
      ...seat,
      status: booked.has(String(seat.seatNumber)) ? 'booked'
        : pending.has(String(seat.seatNumber)) ? 'reserved'
        : seat.status === 'blocked' ? 'blocked' : 'available',
    }));
    callback({
      ...raw,
      id: snap.id,
      seats,
      baseFare: Number(raw.price ?? raw.baseFare ?? 0),
      availableSeats: Math.max(0, totalSeats - booked.size - pending.size),
      from: raw.origin ?? raw.from ?? '',
      to: raw.destination ?? raw.to ?? '',
    } as BusTrip);
  });
}

export async function getTripById(
  db: Firestore,
  tripId: string
): Promise<BusTrip | null> {
  const snap = await getDoc(doc(db, 'busTrips', tripId));
  if (!snap.exists()) return null;
  return { ...(snap.data() as Omit<BusTrip, 'id'>), id: snap.id };
}

export async function getBookingById(
  db: Firestore,
  bookingId: string
): Promise<BusBooking | null> {
  const snap = await getDoc(doc(db, 'busBookings', bookingId));
  if (!snap.exists()) return null;
  return { ...(snap.data() as Omit<BusBooking, 'id'>), id: snap.id };
}

export async function getUserBookings(
  db: Firestore,
  userId: string,
  role: string
): Promise<BusBooking[]> {
  let q;
  if (role === 'customer') {
    q = query(
      collection(db, 'busBookings'),
      where('userId', '==', userId)
    );
  } else {
    q = query(
      collection(db, 'busBookings'),
      orderBy('bookedAt', 'desc')
    );
  }
  const snap = await getDocs(q);
  const results = snap.docs.map((d) => ({ ...(d.data() as Omit<BusBooking, 'id'>), id: d.id }));
  if (role === 'customer') {
    results.sort((a, b) => {
      const getMs = (val: any): number => {
        if (!val) return 0;
        if (typeof val.toMillis === 'function') return val.toMillis();
        if (typeof val.seconds === 'number') return val.seconds * 1000;
        return 0;
      };
      return getMs((b as any).bookedAt) - getMs((a as any).bookedAt);
    });
  }
  return results;
}

export async function getTripBookings(
  db: Firestore,
  tripId: string
): Promise<BusBooking[]> {
  const q = query(
    collection(db, 'busBookings'),
    where('tripId', '==', tripId),
    where('bookingStatus', '!=', 'cancelled'),
    orderBy('bookingStatus'),
    orderBy('bookedAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ ...(d.data() as Omit<BusBooking, 'id'>), id: d.id }));
}

export interface BookSeatsParams {
  tripId: string;
  userId: string;
  bookedBy: string;
  bookedByRole: string;
  bookedByName: string;
  passengerName: string;
  passengerPhone: string;
  passengerEmail?: string;
  seatNumbers: string[];
  paymentMethod: PaymentMethod;
  momoPhone?: string;
}

export async function bookSeats(
  db: Firestore,
  params: BookSeatsParams
): Promise<{ success: boolean; bookingId?: string; ticketCode?: string; error?: string }> {
  const tripRef = doc(db, 'busTrips', params.tripId);
  const bookingsColRef = collection(db, 'busBookings');

  try {
    const result = await runTransaction(db, async (transaction) => {
      const tripSnap = await transaction.get(tripRef);
      if (!tripSnap.exists()) throw new Error('Trip not found');

      const trip = tripSnap.data() as BusTrip;

      if (trip.status === 'departed' || trip.status === 'cancelled') {
        throw new Error('This trip is no longer available for booking');
      }

      const updatedSeats = [...trip.seats];
      for (const seatNum of params.seatNumbers) {
        const idx = updatedSeats.findIndex((s) => s.seatNumber === seatNum);
        if (idx === -1) throw new Error(`Seat ${seatNum} does not exist`);
        if (updatedSeats[idx].status !== 'available') {
          throw new Error(`Seat ${seatNum} is no longer available. Please reselect.`);
        }
      }

      const totalFare = trip.baseFare * params.seatNumbers.length;

      if (params.paymentMethod === 'wallet') {
        const walletRef = doc(db, 'wallets', params.userId);
        const walletSnap = await transaction.get(walletRef);
        if (!walletSnap.exists()) throw new Error('Wallet not found. Please top up first.');
        const wallet = walletSnap.data();
        if ((wallet.balance ?? 0) < totalFare) {
          throw new Error(
            `Insufficient wallet balance. Need ${totalFare.toLocaleString()} XAF, have ${(wallet.balance ?? 0).toLocaleString()} XAF.`
          );
        }
        transaction.update(walletRef, {
          balance: wallet.balance - totalFare,
          updatedAt: serverTimestamp(),
        });
      }

      const ticketCode = generateTicketCode();
      const newBookingRef = doc(bookingsColRef);

      const booking = {
        tripId: params.tripId,
        userId: params.userId,
        bookedBy: params.bookedBy,
        bookedByRole: params.bookedByRole,
        bookedByName: params.bookedByName,
        passengerName: params.passengerName,
        passengerPhone: params.passengerPhone,
        passengerEmail: params.passengerEmail ?? null,
        seatNumbers: params.seatNumbers,
        numberOfSeats: params.seatNumbers.length,
        farePerSeat: trip.baseFare,
        totalFare,
        paymentMethod: params.paymentMethod,
        paymentStatus: params.paymentMethod === 'wallet' ? 'paid' : 'pending',
        bookingStatus: params.paymentMethod === 'wallet' ? 'confirmed' : 'pending',
        ticketCode,
        from: trip.from,
        to: trip.to,
        departureDate: trip.departureDate,
        departureTime: trip.departureTime,
        busCompany: trip.busCompany,
        busNumber: trip.busNumber,
        busType: trip.busType ?? null,
        bookedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      transaction.set(newBookingRef, booking);

      for (const seatNum of params.seatNumbers) {
        const idx = updatedSeats.findIndex((s) => s.seatNumber === seatNum);
        updatedSeats[idx] = {
          ...updatedSeats[idx],
          status: 'booked',
          bookedBy: params.userId,
          bookingId: newBookingRef.id,
          bookedAt: serverTimestamp() as unknown as Timestamp,
          bookedByRole: params.bookedByRole as any,
          bookedByName: params.bookedByName,
        };
      }

      transaction.update(tripRef, {
        seats: updatedSeats,
        availableSeats: trip.availableSeats - params.seatNumbers.length,
        updatedAt: serverTimestamp(),
      });

      return { bookingId: newBookingRef.id, ticketCode };
    });

    return { success: true, ...result };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Booking failed. Please try again.',
    };
  }
}

export async function cancelBooking(db: Firestore, bookingId: string): Promise<void> {
  const bookingRef = doc(db, 'busBookings', bookingId);
  const bookingSnap = await getDoc(bookingRef);
  if (!bookingSnap.exists()) throw new Error('Booking not found');

  const booking = bookingSnap.data() as BusBooking;
  const tripRef = doc(db, 'busTrips', booking.tripId);

  await runTransaction(db, async (transaction) => {
    const tripSnap = await transaction.get(tripRef);
    if (!tripSnap.exists()) throw new Error('Trip not found');

    const trip = tripSnap.data() as BusTrip;
    const updatedSeats = trip.seats.map((seat) => {
      if (booking.seatNumbers.includes(seat.seatNumber)) {
        const { bookedBy: _b, bookingId: _id, bookedAt: _at, bookedByRole: _role, bookedByName: _name, ...rest } = seat;
        return { ...rest, status: 'available' as const };
      }
      return seat;
    });

    if (booking.paymentStatus === 'paid' && booking.paymentMethod === 'wallet') {
      const walletRef = doc(db, 'wallets', booking.userId);
      const walletSnap = await transaction.get(walletRef);
      if (walletSnap.exists()) {
        transaction.update(walletRef, {
          balance: (walletSnap.data().balance ?? 0) + booking.totalFare,
          updatedAt: serverTimestamp(),
        });
      }
    }

    transaction.update(bookingRef, {
      bookingStatus: 'cancelled',
      paymentStatus: booking.paymentStatus === 'paid' ? 'refunded' : 'failed',
      updatedAt: serverTimestamp(),
    });

    transaction.update(tripRef, {
      seats: updatedSeats,
      availableSeats: trip.availableSeats + booking.seatNumbers.length,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function confirmMomoBooking(
  db: Firestore,
  bookingId: string,
  paymentReference: string,
  tripId: string,
  seatNumbers: string[]
): Promise<void> {
  const bookingRef = doc(db, 'busBookings', bookingId);
  const tripRef = doc(db, 'busTrips', tripId);

  await runTransaction(db, async (transaction) => {
    const tripSnap = await transaction.get(tripRef);
    if (!tripSnap.exists()) throw new Error('Trip not found');

    const trip = tripSnap.data() as BusTrip;
    const updatedSeats = trip.seats.map((seat) => {
      if (seatNumbers.includes(seat.seatNumber)) {
        return { ...seat, status: 'booked' as const };
      }
      return seat;
    });

    transaction.update(bookingRef, {
      paymentStatus: 'paid',
      bookingStatus: 'confirmed',
      paymentReference,
      updatedAt: serverTimestamp(),
    });

    transaction.update(tripRef, {
      seats: updatedSeats,
      availableSeats: trip.availableSeats - seatNumbers.length,
      updatedAt: serverTimestamp(),
    });
  });
}
