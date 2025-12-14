export type User = {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    walletBalance: number;
    paymentHistoryIds?: string[];
};

export type Vendor = {
    id: string;
    name: string;
    // Add other vendor properties as needed
};
