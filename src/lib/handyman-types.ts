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
    location?: { latitude: number; longitude: number };
    address?: string;
    isVerified: boolean;
    bio?: string;
};

export type ServiceCategory = {
    id: 'plumbing' | 'electrical' | 'carpentry' | 'repair' | 'painting' | 'barber' | 'nailtech' | 'hairstylist' | 'tailor' | 'mechanic';
    label: string;
    icon: any; // Lucide icon component
};
