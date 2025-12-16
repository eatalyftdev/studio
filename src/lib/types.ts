
export type User = {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber?: string;
    paymentHistoryIds?: string[];
};

export type Ride = {
    id: string;
    pickupLocation: string;
    dropoffLocation: string;
    fare: number;
    createdAt: any;
    status: string;
};

export type Vendor = {
    id: string;
    name: string;
    // Add other vendor properties as needed
};

export type Order = {
    id: string;
    orderId: string;
    userId: string;
    orderType: 'food' | 'parcel';
    totalAmount: number;
    status: string;
    createdAt: any; // Firestore Timestamp
    details: any;
};
