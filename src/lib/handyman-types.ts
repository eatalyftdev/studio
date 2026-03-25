export type ProfessionalRates = {
    standard: number;
    install: number;
    emergency: number;
    consultation: number;
};

export type Handyman = {
    id: string;
    firstName: string;
    lastName: string;
    specialty: string;
    rating: number;
    jobsCompleted: number;
    ratePerHour: number;
    rates?: ProfessionalRates;
    profileImageUrl: string;
    isTopRated: boolean;
    location?: { latitude: number; longitude: number };
    address?: string;
    isVerified: boolean;
    bio?: string;
    email?: string;
    phoneNumber?: string;
};

export type Nanny = {
    id: string;
    firstName: string;
    lastName: string;
    serviceType: string;
    rating: number;
    jobsCompleted: number;
    ratePerHour: number;
    rates?: ProfessionalRates;
    profileImageUrl: string;
    isVerified: boolean;
    location?: { latitude: number; longitude: number };
    address?: string;
    bio?: string;
};

export type ServiceCategory = {
    id: 'plumbing' | 'electrical' | 'carpentry' | 'repair' | 'painting' | 'barber' | 'nailtech' | 'hairstylist' | 'tailor' | 'mechanic';
    label: string;
    icon: any; // Lucide icon component
};
