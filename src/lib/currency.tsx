'use client';

/**
 * EataLyft FX — Currency Context (Phase 3)
 *
 * Mirrors `src/lib/i18n.tsx`: display currency with geo-detected default,
 * manual override persisted to localStorage (+ server preference for
 * signed-in users, fire-and-forget), and XAF-minor → display formatting.
 *
 * Resolution order: manual localStorage → server preference (signed-in) →
 * geo-detect (/api/fx/detect) → XAF base.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '@/firebase';
import { useTranslation } from '@/lib/i18n';

export interface CurrencyOption {
  code: string;
  name: string;
  symbol: string;
  icon: string;
  decimalPlaces: number;
  isSelectable: boolean;
}

interface CurrencyContextType {
  /** Display currency (ISO 4217). XAF = platform base. */
  currency: string;
  /** Detected country (ISO alpha-2) or null. */
  country: string | null;
  /** Selectable currencies for the toggle. */
  currencies: CurrencyOption[];
  /** Current XAF→XXX rates keyed `XAF-USD`, plus all engine pairs. */
  rates: Record<string, number>;
  loading: boolean;
  /** Manual selection — persists locally and server-side when signed in. */
  setCurrency: (code: string) => void;
  /** Format an XAF-minor amount in the display currency. */
  formatXaf: (amountMinorXaf: number, overrideCurrency?: string) => string;
  /** Convert XAF-minor to target-currency minor units (for math, not display). */
  convertMinor: (amountMinorXaf: number, target?: string) => number;
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

const LS_CURRENCY = 'eatalyft-currency';
const LS_MANUAL = 'eatalyft-currency-manual';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, init);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const { language } = useTranslation();
  const [currency, setCurrencyState] = useState('XAF');
  const [country, setCountry] = useState<string | null>(null);
  const [currencies, setCurrencies] = useState<CurrencyOption[]>([]);
  const [rates, setRates] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const booted = useRef(false);

  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    (async () => {
      // 1. Manual local preference wins immediately (no flicker later).
      let manual: string | null = null;
      try {
        if (localStorage.getItem(LS_MANUAL) === '1') {
          manual = (localStorage.getItem(LS_CURRENCY) || '').toUpperCase() || null;
        }
      } catch { /* storage unavailable */ }
      if (manual) setCurrencyState(manual);

      // 2. Catalog + rates in parallel (public, cached server-side).
      const [catRes, ratesRes, detectRes] = await Promise.all([
        fetchJson<{ currencies: CurrencyOption[] }>('/api/fx/currencies'),
        fetchJson<{ rates: Array<{ base: string; quote: string; rate: number }> }>('/api/fx/rates'),
        manual ? null : fetchJson<{ country: string; currency: string }>('/api/fx/detect'),
      ]);
      if (catRes?.currencies) setCurrencies(catRes.currencies);
      if (ratesRes?.rates) {
        const map: Record<string, number> = {};
        for (const r of ratesRes.rates) map[`${r.base}-${r.quote}`] = r.rate;
        setRates(map);
      }

      // 3. Resolve display currency.
      if (manual) {
        setLoading(false);
        return;
      }
      let resolved: string | null = null;
      let detectedCountry: string | null = null;
      // 3a. Server preference for signed-in users.
      try {
        const token = await auth?.currentUser?.getIdToken().catch(() => null);
        if (token) {
          const pref = await fetchJson<{ preference: { displayCurrency: string; selectedManually: boolean } | null }>(
            '/api/fx/preference',
            { headers: { Authorization: `Bearer ${token}` } },
          );
          if (pref?.preference?.displayCurrency) resolved = pref.preference.displayCurrency;
        }
      } catch { /* ignore — fall through to geo */ }
      // 3b. Geo-detect.
      if (!resolved && detectRes) {
        resolved = detectRes.currency?.toUpperCase() ?? null;
        detectedCountry = detectRes.country ?? null;
      }
      if (resolved) {
        setCurrencyState(resolved);
        try { localStorage.setItem(LS_CURRENCY, resolved); } catch { /* ignore */ }
      }
      if (detectedCountry) setCountry(detectedCountry);
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setCurrency = useCallback((code: string) => {
    const next = code.toUpperCase();
    setCurrencyState(next);
    try {
      localStorage.setItem(LS_CURRENCY, next);
      localStorage.setItem(LS_MANUAL, '1');
    } catch { /* ignore */ }
    // Fire-and-forget server persistence for signed-in users.
    (async () => {
      try {
        const token = await auth?.currentUser?.getIdToken().catch(() => null);
        if (!token) return;
        await fetch('/api/fx/preference', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ currency: next, selectedManually: true }),
        });
      } catch { /* non-fatal */ }
    })();
  }, [auth]);

  const decimalsFor = useCallback((code: string): number => {
    return currencies.find((c) => c.code === code)?.decimalPlaces ?? (code === 'XAF' || code === 'XOF' ? 0 : 2);
  }, [currencies]);

  const convertMinor = useCallback((amountMinorXaf: number, target?: string): number => {
    const code = (target ?? currency).toUpperCase();
    if (code === 'XAF') return Math.round(amountMinorXaf);
    const rate = rates[`XAF-${code}`];
    if (!rate || !(rate > 0)) return Math.round(amountMinorXaf); // rates missing → show XAF value
    return Math.round(amountMinorXaf * rate * 10 ** decimalsFor(code));
  }, [currency, rates, decimalsFor]);

  const formatXaf = useCallback((amountMinorXaf: number, overrideCurrency?: string): string => {
    const code = (overrideCurrency ?? currency).toUpperCase();
    const locale = language === 'fr' ? 'fr-CM' : 'en-CM';
    const minor = convertMinor(amountMinorXaf, code);
    const major = minor / 10 ** decimalsFor(code);
    try {
      return new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(major);
    } catch {
      return `${major.toLocaleString(locale)} ${code}`;
    }
  }, [currency, language, convertMinor, decimalsFor]);

  const value = useMemo<CurrencyContextType>(() => ({
    currency,
    country,
    currencies,
    rates,
    loading,
    setCurrency,
    formatXaf,
    convertMinor,
  }), [currency, country, currencies, rates, loading, setCurrency, formatXaf, convertMinor]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextType {
  const ctx = useContext(CurrencyContext);
  if (ctx === undefined) throw new Error('useCurrency must be used within a CurrencyProvider');
  return ctx;
}
