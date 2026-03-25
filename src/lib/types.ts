
export type User = {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber?: string;
    paymentHistoryIds?: string[];
    role?: string;
};

export type Ride = {
    id: string;
    pickupLocation: string;
    dropoffLocation: string;
    fare: number;
    createdAt: Date | { seconds: number; nanoseconds: number };
    status: 'pending' | 'accepted' | 'matched' | 'completed' | 'cancelled' | string;
    tip?: number;
    paymentMethod?: string;
    paymentStatus?: string;
    pickupCoords?: { latitude: number; longitude: number };
    dropoffCoords?: { latitude: number; longitude: number };
};

export type Vendor = {
    id: string;
    name: string;
    // Add other vendor properties as needed
};

export type Agency = {
    id: string;
    name: string;
    email: string;
    phoneNumber: string;
    isVerified: boolean;
    managerId?: string;
    status: 'active' | 'pending' | 'suspended';
    fleetSize: number;
}

export type Order = {
    id: string;
    orderId: string;
    userId: string;
    orderType: 'food' | 'parcel';
    totalAmount: number;
    status: string;
    createdAt: Date | { seconds: number; nanoseconds: number };
    details: Record<string, any>;
};

export type ApiResponse<T = any> = 
  | { success: true; data: T } 
  | { success: false; error: string };

