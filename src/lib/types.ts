export type User = {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber?: string;
    walletBalance?: number;
    paymentHistoryIds?: string[];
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
