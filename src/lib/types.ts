export type User = {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phoneNumber: string;
    walletBalance: number;
    paymentHistoryIds?: string[];
};
