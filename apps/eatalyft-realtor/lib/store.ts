import { create } from 'zustand';

export type RealtorRole = 'realtor' | 'owner' | 'hotel_manager';

interface Onboarding {
  role: RealtorRole;
  phone: string | null;
  countryCode: string;
  cityId: string;
  cityName: string;
  neighborhoodId: string;
  neighborhood: string;
  photoUrl: string | null;
  agencyName: string;
  licence: string;
  languages: string[];
  bio: string;
  set: (patch: Partial<Onboarding>) => void;
  reset: () => void;
}

const initial = {
  role: 'realtor' as RealtorRole,
  phone: null as string | null,
  countryCode: 'CM',
  cityId: '',
  cityName: '',
  neighborhoodId: '',
  neighborhood: '',
  photoUrl: null as string | null,
  agencyName: '',
  licence: '',
  languages: ['French'],
  bio: '',
};

export const useOnboarding = create<Onboarding>((set) => ({
  ...initial,
  set: (patch) => set(patch),
  reset: () => set(initial),
}));

interface Session {
  uid: string | null;
  kycStatus: string;
  kycTier: number;
  setSession: (uid: string | null) => void;
  setKyc: (status: string, tier: number) => void;
}

export const useSession = create<Session>((set) => ({
  uid: null,
  kycStatus: 'NOT_STARTED',
  kycTier: 0,
  setSession: (uid) => set({ uid }),
  setKyc: (kycStatus, kycTier) => set({ kycStatus, kycTier }),
}));
