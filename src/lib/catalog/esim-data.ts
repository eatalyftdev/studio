/**
 * eSIM catalog — DEMO DATA.
 * -----------------------------------------------------------------------------
 * This module holds the sample catalog rendered on /esim while no real
 * eSIM provider API is configured. The shape mirrors what a future provider
 * adapter (e.g. Airalo / Holafly partner API) will return.
 *
 * To wire a live provider later:
 *   1. Keep this shape (or extend it).
 *   2. Replace the static array with data fetched from your adapter.
 *   3. No changes are required in src/components/marketing/catalog/esim-catalog.
 * -----------------------------------------------------------------------------
 */

export interface EsimPlan {
  id: string;
  provider: string;
  country: string;
  region: 'africa' | 'europe' | 'americas' | 'asia';
  dataGb: number;
  days: number;
  speed: string;
  priceXaf: number;
  priceUsd: number;
  popular?: boolean;
}

export type EsimRegion = EsimPlan['region'];

export const ESIM_REGIONS: Record<EsimRegion, string> = {
  africa: 'Africa',
  europe: 'Europe',
  americas: 'Americas',
  asia: 'Asia',
};

export const ESIM_PROVIDERS = ['Airalo', 'Holafly', 'Nomad', 'FlexiRoam'] as const;

export const ESIM_PLANS: EsimPlan[] = [
  { id: 'air-cm-1g',  provider: 'Airalo',   country: 'Cameroon',      region: 'africa',   dataGb: 1,  days: 7,  speed: '4G/5G', priceXaf: 1875,  priceUsd: 3,   popular: true },
  { id: 'air-cm-3g',  provider: 'Airalo',   country: 'Cameroon',      region: 'africa',   dataGb: 3,  days: 30, speed: '4G/5G', priceXaf: 5625,  priceUsd: 9 },
  { id: 'air-ng-2g',  provider: 'Airalo',   country: 'Nigeria',       region: 'africa',   dataGb: 2,  days: 15, speed: '4G/5G', priceXaf: 4375,  priceUsd: 7 },
  { id: 'air-sn-1g',  provider: 'Airalo',   country: 'Senegal',       region: 'africa',   dataGb: 1,  days: 15, speed: '4G/5G', priceXaf: 2500,  priceUsd: 4 },
  { id: 'air-ae-3g',  provider: 'Airalo',   country: 'United Arab Emirates', region: 'asia', dataGb: 3, days: 30, speed: '5G',    priceXaf: 5625,  priceUsd: 9 },
  { id: 'hol-fr-5g',  provider: 'Holafly',  country: 'France',        region: 'europe',   dataGb: 5,  days: 15, speed: '5G',    priceXaf: 3750,  priceUsd: 6,   popular: true },
  { id: 'hol-us-10g', provider: 'Holafly',  country: 'USA & Canada',  region: 'americas', dataGb: 10, days: 30, speed: '5G',    priceXaf: 13125, priceUsd: 21 },
  { id: 'hol-ke-3g',  provider: 'Holafly',  country: 'Kenya',         region: 'africa',   dataGb: 3,  days: 15, speed: '4G/5G', priceXaf: 6250,  priceUsd: 10 },
  { id: 'nom-uk-3g',  provider: 'Nomad',    country: 'United Kingdom', region: 'europe',  dataGb: 3,  days: 15, speed: '4G/5G', priceXaf: 5625,  priceUsd: 9 },
  { id: 'nom-gh-5g',  provider: 'Nomad',    country: 'Ghana',         region: 'africa',   dataGb: 5,  days: 30, speed: '4G/5G', priceXaf: 6250,  priceUsd: 10, popular: true },
  { id: 'flex-ci-05', provider: 'FlexiRoam', country: "Côte d'Ivoire", region: 'africa',  dataGb: 0.5, days: 7, speed: '4G',    priceXaf: 1250,  priceUsd: 2 },
  { id: 'flex-de-10', provider: 'FlexiRoam', country: 'Germany',       region: 'europe',   dataGb: 10, days: 30, speed: '5G',    priceXaf: 8750,  priceUsd: 14 },
];