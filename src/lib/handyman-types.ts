export type Handyman = {
    id: string;
    firstName: string;
    lastName: string;
    specialty: string;
    rating: number;
    jobsCompleted: number;
    ratePerHour: number;
    profileImageUrl: string;
    isTopRated: boolean;
};

export type ServiceCategory = {
    id: 'plumbing' | 'electrical' | 'carpentry' | 'repair' | 'painting';
    label: string;
    icon: any; // Lucide icon component
};
