import { create } from 'zustand';
import { BusTrip, BusBooking } from '@/lib/types/bus';

type LocationStatus = 'detecting' | 'detected' | 'denied' | 'manual';

interface BusStore {
  trips: BusTrip[];
  tripsLoading: boolean;
  tripsError: string | null;
  setTrips: (trips: BusTrip[]) => void;
  setTripsLoading: (v: boolean) => void;
  setTripsError: (e: string | null) => void;

  selectedTrip: BusTrip | null;
  setSelectedTrip: (trip: BusTrip | null) => void;

  selectedSeats: string[];
  toggleSeat: (seatNumber: string) => void;
  clearSelectedSeats: () => void;

  bookingLoading: boolean;
  setBookingLoading: (v: boolean) => void;

  myBookings: BusBooking[];
  setMyBookings: (bookings: BusBooking[]) => void;

  searchFrom: string;
  searchTo: string;
  searchDate: string;
  setSearchFrom: (v: string) => void;
  setSearchTo: (v: string) => void;
  setSearchDate: (v: string) => void;

  // Location-first discovery
  detectedCity: string | null;
  locationStatus: LocationStatus;
  destinationFilter: string | null;
  setDetectedCity: (city: string | null) => void;
  setLocationStatus: (s: LocationStatus) => void;
  setDestinationFilter: (dest: string | null) => void;
}

export const useBusStore = create<BusStore>((set, get) => ({
  trips: [],
  tripsLoading: false,
  tripsError: null,
  setTrips: (trips) => set({ trips }),
  setTripsLoading: (v) => set({ tripsLoading: v }),
  setTripsError: (e) => set({ tripsError: e }),

  selectedTrip: null,
  setSelectedTrip: (trip) => set({ selectedTrip: trip, selectedSeats: [] }),

  selectedSeats: [],
  toggleSeat: (seatNumber) => {
    const { selectedSeats } = get();
    const MAX_SEATS = 5;
    if (selectedSeats.includes(seatNumber)) {
      set({ selectedSeats: selectedSeats.filter((s) => s !== seatNumber) });
    } else if (selectedSeats.length < MAX_SEATS) {
      set({ selectedSeats: [...selectedSeats, seatNumber] });
    }
  },
  clearSelectedSeats: () => set({ selectedSeats: [] }),

  bookingLoading: false,
  setBookingLoading: (v) => set({ bookingLoading: v }),

  myBookings: [],
  setMyBookings: (bookings) => set({ myBookings: bookings }),

  searchFrom: '',
  searchTo: '',
  searchDate: '',
  setSearchFrom: (v) => set({ searchFrom: v }),
  setSearchTo: (v) => set({ searchTo: v }),
  setSearchDate: (v) => set({ searchDate: v }),

  // Location-first discovery
  detectedCity: null,
  locationStatus: 'detecting',
  destinationFilter: null,
  setDetectedCity: (city) => set({ detectedCity: city }),
  setLocationStatus: (s) => set({ locationStatus: s }),
  setDestinationFilter: (dest) => set({ destinationFilter: dest }),
}));
