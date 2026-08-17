/**
 * Demo data for the Bento command-center showcase.
 * Every card reads from this module — replace the arrays with live API data
 * when integrating; nothing else in the cards needs to change.
 */

export type Driver = {
  id: string;
  name: string;
  area: string;
  rating: number;
  trips: number;
  online: boolean;
};

export const DRIVERS: Driver[] = [
  { id: 'd-101', name: 'Nji Kelvin', area: 'Bamenda CBD', rating: 4.9, trips: 128, online: true },
  { id: 'd-102', name: 'Fon Derek', area: 'Mankon', rating: 4.7, trips: 96, online: true },
  { id: 'd-103', name: 'Tatah Marie', area: 'Nkwen', rating: 4.9, trips: 210, online: true },
  { id: 'd-104', name: 'Asobo Daniel', area: 'Mile 6', rating: 4.4, trips: 54, online: false },
  { id: 'd-105', name: 'Nformi Grace', area: 'Bambili', rating: 4.8, trips: 143, online: true },
  { id: 'd-106', name: 'Bih Loveline', area: 'Ntambeng', rating: 4.6, trips: 87, online: true },
];

export type Metric = {
  label: string;
  value: string;
  delta: string;
  up: boolean;
};

export const METRICS: Metric[] = [
  { label: 'Active drivers', value: '214', delta: '+12', up: true },
  { label: 'Open orders', value: '86', delta: '-4', up: false },
  { label: 'Completed today', value: '512', delta: '+38', up: true },
  { label: 'Payouts queued', value: '34', delta: '+6', up: true },
  { label: 'Avg. ETA', value: '4.2m', delta: '-0.3m', up: true },
  { label: 'Revenue (XAF)', value: '1.28M', delta: '+9%', up: true },
];

export const SEARCH_PROMPTS = [
  'Search orders by customer…',
  'Find a driver near Bamenda CBD…',
  'Check payout for rider #4821…',
  'Compare MTN vs ORANGE settlements…',
  'Flag a late food order…',
];

export type GatewayStatus = {
  name: string;
  value: string;
  tone: 'ok' | 'warn' | 'busy';
};

export const GATEWAYS: GatewayStatus[] = [
  { name: 'MTN gateway', value: 'operational', tone: 'ok' },
  { name: 'ORANGE gateway', value: 'operational', tone: 'ok' },
  { name: 'Webhook queue', value: '12 pending', tone: 'busy' },
  { name: 'Firestore sync', value: 'live', tone: 'ok' },
  { name: 'EataPay wallet', value: 'stable', tone: 'ok' },
];

export const NOTIFICATIONS = [
  'Payout batch #114 settled',
  'Driver d-105 offline',
  'MTN webhook retry (2x)',
  'New vendor onboarded: Savanna Grill',
];

export const MANIFEST_LINES = [
  'Ride EATALYFT-RIDE-4821 · Bamenda CBD → Nkwen',
  'Driver Nji Kelvin · Toyota Yaris',
  'Fare 1,850 XAF · MTN Mobile Money',
  'Protocol fee 2% · Total 1,887 XAF',
  'Status: PROCESSING · webhook pending',
  'ETA 4 min · USSD prompt sent 09:42',
];
