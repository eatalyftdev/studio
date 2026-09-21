/**
 * mobile/shared/fx.ts — multi-currency for apps (Phase 2).
 *
 * Geo-detected currency on first launch, manual selector persisted in
 * AsyncStorage (non-secret, fine), live rates board, signed quotes with
 * countdowns, integer-minor-unit formatting. Server stays authoritative.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { api, ApiError } from './api';
import { auth } from './firebase';

export interface FxCurrency {
  code: string;
  name: string;
  symbol: string;
  icon: string;
  decimalPlaces: number;
  isSelectable: boolean;
}

export interface FxRate {
  base: string;
  quote: string;
  rate: number;
  source: string;
  fetchedAt: string;
  isManualOverride: boolean;
}

export interface SignedFxQuote {
  quoteId: string;
  from: string;
  to: string;
  amountMinor: number;
  quotedMinor: number;
  rateUsed: number;
  expiresAt: string;
  signature: string;
}

const LS_CURRENCY = 'eatalyft.currency';
const LS_MANUAL = 'eatalyft.currency.manual';
const ZERO_DECIMAL = ['XAF', 'XOF', 'JPY'];

export function decimalsFor(code: string, catalog?: FxCurrency[]): number {
  const hit = catalog?.find((c) => c.code === code)?.decimalPlaces;
  if (typeof hit === 'number') return hit;
  return ZERO_DECIMAL.includes(code.toUpperCase()) ? 0 : 2;
}

export function formatMinor(minor: number, currency: string, catalog?: FxCurrency[], locale = 'fr-CM'): string {
  const code = currency.toUpperCase();
  const major = minor / 10 ** decimalsFor(code, catalog);
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(major);
  } catch {
    return `${major.toLocaleString(locale)} ${code}`;
  }
}

export function quoteCountdownMs(expiresAt: string, now = Date.now()): number {
  return Math.max(0, new Date(expiresAt).getTime() - now);
}

interface CurrencyState {
  currency: string;
  country: string | null;
  rates: FxRate[];
  catalog: FxCurrency[];
  loading: boolean;
  initialized: boolean;
  init: () => Promise<void>;
  setCurrency: (code: string) => Promise<void>;
  refreshRates: () => Promise<void>;
  rateXafTo: (code: string) => number | null;
}

export const useCurrencyStore = create<CurrencyState>((set, get) => ({
  currency: 'XAF',
  country: null,
  rates: [],
  catalog: [],
  loading: true,
  initialized: false,

  init: async () => {
    if (get().initialized) return;
    try {
      const [manual, saved] = await Promise.all([
        AsyncStorage.getItem(LS_MANUAL),
        AsyncStorage.getItem(LS_CURRENCY),
      ]);
      if (manual === '1' && saved) set({ currency: saved.toUpperCase() });
    } catch {
      // storage unavailable
    }
    await get().refreshRates();
    const { currency } = get();
    try {
      // Geo-detect unless the user chose manually.
      const manual = await AsyncStorage.getItem(LS_MANUAL);
      if (manual !== '1') {
        const d = await api.get<{ country: string; currency: string }>('/api/fx/detect').catch(() => null);
        if (d?.currency) {
          set({ currency: d.currency.toUpperCase(), country: d.country });
          await AsyncStorage.setItem(LS_CURRENCY, d.currency.toUpperCase()).catch(() => {});
        }
      }
      // Signed-in users: server preference wins over geo (not over manual).
      if (manual !== '1' && auth.currentUser) {
        const p = await api.get<{ preference: { displayCurrency: string } | null }>('/api/fx/preference').catch(() => null);
        if (p?.preference?.displayCurrency) {
          set({ currency: p.preference.displayCurrency.toUpperCase() });
        }
      }
      const cat = await api.get<{ currencies: FxCurrency[] }>('/api/fx/currencies').catch(() => null);
      if (cat?.currencies) set({ catalog: cat.currencies });
    } catch {
      // offline — XAF base + cached rates stand
    } finally {
      set({ loading: false, initialized: true, currency: get().currency || currency });
    }
  },

  setCurrency: async (code: string) => {
    const next = code.toUpperCase();
    set({ currency: next });
    try {
      await AsyncStorage.setItem(LS_CURRENCY, next);
      await AsyncStorage.setItem(LS_MANUAL, '1');
    } catch {
      // ignore
    }
    // Fire-and-forget server persistence (guests get 401 — fine).
    api.post('/api/fx/preference', { currency: next }).catch(() => {});
  },

  refreshRates: async () => {
    try {
      const j = await api.get<{ rates: FxRate[] }>('/api/fx/rates');
      if (j.rates) set({ rates: j.rates });
    } catch {
      // keep last-known
    }
  },

  rateXafTo: (code: string) => {
    if (code.toUpperCase() === 'XAF') return 1;
    const hit = get().rates.find((r) => r.base === 'XAF' && r.quote === code.toUpperCase());
    return hit && hit.rate > 0 ? hit.rate : null;
  },
}));

export async function fetchQuote(input: { from: string; to: string; amountMinor: number }): Promise<SignedFxQuote> {
  try {
    const j = await api.post<{ quote: SignedFxQuote }>('/api/fx/quote', input);
    return j.quote;
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(undefined, 'Quote unavailable. Check your connection.', 0);
  }
}

export { ApiError };
