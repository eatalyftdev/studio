'use client';

import { useUser, useCollection } from '@/firebase';
import { useFirestore, useMemoFirebase } from '@/firebase/provider';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import { collection, query, orderBy } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Car, Utensils, Bus, ArrowLeft } from 'lucide-react';
import { format } from 'date-fns';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

// Simplified types based on backend.json
type Ride = { id: string; pickupLocation: string; dropoffLocation: string; fare: number; createdAt: any; status: string; };
type FoodOrder = { id: string; restaurantId: string; totalAmount: number; orderDate: any; status: string; items: { name: string; quantity: number }[] };
type BusBooking = { id: string; busId: string; seatNumber: string; bookingDate: any; paymentStatus: string; };

export default function HistoryPage() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const firestore = useFirestore();

  const ridesQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `users/${user.uid}/rides`), orderBy('createdAt', 'desc'));
  }, [firestore, user]);

  const foodOrdersQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `users/${user.uid}/food_orders`), orderBy('orderDate', 'desc'));
  }, [firestore, user]);
  
  const busBookingsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, `users/${user.uid}/bus_bookings`), orderBy('bookingDate', 'desc'));
  }, [firestore, user]);

  const { data: rides, isLoading: ridesLoading, error: ridesError } = useCollection<Ride>(ridesQuery);
  const { data: foodOrders, isLoading: ordersLoading, error: ordersError } = useCollection<FoodOrder>(foodOrdersQuery);
  const { data: busBookings, isLoading: bookingsLoading, error: bookingsError } = useCollection<BusBooking>(busBookingsQuery);

  if (isUserLoading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    router.push('/login');
    return <LoadingSpinner />;
  }

  const renderContent = (
    isLoading: boolean,
    error: Error | null,
    data: any[] | null,
    emptyMessage: string,
    renderItem: (item: any) => React.ReactNode
  ) => {
    if (isLoading) {
      return <p className="text-center text-muted-foreground mt-8">Loading history...</p>;
    }
    if (error) {
      return <p className="text-center text-destructive mt-8">Could not fetch history. Check permissions.</p>;
    }
    // Filter out the placeholder "_init" document
    const filteredData = data?.filter(item => item.id !== '_init');
    if (!filteredData || filteredData.length === 0) {
      return <p className="text-center text-muted-foreground mt-8">{emptyMessage}</p>;
    }
    return <div className="space-y-4 mt-6">{filteredData.map(renderItem)}</div>;
  };


  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-sm border-b">
        <div className="container mx-auto flex h-16 items-center">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/profile">
              <ArrowLeft />
              <span className="sr-only">Back to Profile</span>
            </Link>
          </Button>
          <h1 className="text-lg font-bold ml-4">Order History</h1>
        </div>
      </header>
      <main className="flex-1 p-4 md:p-6">
        <div className="container mx-auto max-w-4xl">
          <Tabs defaultValue="rides">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="rides"><Car className="mr-2 h-4 w-4" />Rides</TabsTrigger>
              <TabsTrigger value="orders"><Utensils className="mr-2 h-4 w-4" />Food</TabsTrigger>
              <TabsTrigger value="bookings"><Bus className="mr-2 h-4 w-4" />Bus</TabsTrigger>
            </TabsList>
            
            <TabsContent value="rides">
                {renderContent(ridesLoading, ridesError, rides, "No ride history found.", (ride: Ride) => (
                     <Card key={ride.id}>
                        <CardHeader>
                        <CardTitle className="text-base">Ride on {ride.createdAt ? format(ride.createdAt.toDate(), 'PPP') : ''}</CardTitle>
                        <CardDescription>{ride.pickupLocation} to {ride.dropoffLocation}</CardDescription>
                        </CardHeader>
                        <CardContent className="flex justify-between items-center">
                        <span className="text-sm font-semibold capitalize px-2 py-1 rounded-full bg-secondary text-secondary-foreground">{ride.status}</span>
                        <span className="text-lg font-bold">₣{ride.fare.toFixed(2)}</span>
                        </CardContent>
                    </Card>
                ))}
            </TabsContent>

            <TabsContent value="orders">
                {renderContent(ordersLoading, ordersError, foodOrders, "No food order history found.", (order: FoodOrder) => (
                    <Card key={order.id}>
                        <CardHeader>
                        <CardTitle className="text-base">Order on {order.orderDate ? format(order.orderDate.toDate(), 'PPP') : ''}</CardTitle>
                        <CardDescription>{order.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}</CardDescription>
                        </CardHeader>
                        <CardContent className="flex justify-between items-center">
                        <span className="text-sm font-semibold capitalize px-2 py-1 rounded-full bg-secondary text-secondary-foreground">{order.status}</span>
                        <span className="text-lg font-bold">₣{order.totalAmount.toFixed(2)}</span>
                        </CardContent>
                    </Card>
                ))}
            </TabsContent>
            
            <TabsContent value="bookings">
                {renderContent(bookingsLoading, bookingsError, busBookings, "No bus booking history found.", (booking: BusBooking) => (
                    <Card key={booking.id}>
                        <CardHeader>
                            <CardTitle className="text-base">Booking on {booking.bookingDate ? format(booking.bookingDate.toDate(), 'PPP') : ''}</CardTitle>
                            <CardDescription>Seat: {booking.seatNumber}</CardDescription>
                        </CardHeader>
                        <CardContent className="flex justify-between items-center">
                            <span className="text-sm font-semibold capitalize px-2 py-1 rounded-full bg-secondary text-secondary-foreground">{booking.paymentStatus}</span>
                        </CardContent>
                    </Card>
                ))}
            </TabsContent>

          </Tabs>
        </div>
      </main>
    </div>
  );
}
