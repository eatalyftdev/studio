'use client';

/**
 * InAppPlaceAutocomplete
 *
 * A keyboard-zoom-safe place picker for iOS + Android. Renders predictions
 * inside a custom in-app dropdown (NOT the Google web component or the
 * native browser address bar) so we get the same chrome on every device
 * and no page zoom when the keyboard opens.
 *
 * Critical iOS detail: Mobile Safari auto-zooms any text input whose
 * computed font-size is < 16px. We force `font-size: 16px` on the input
 * via inline style so Tailwind text-sm utilities cannot accidentally
 * override it.
 *
 * Uses the modern Google Places API (AutocompleteSuggestion +
 * Place.fetchFields) — same library the rest of the app already loads.
 *
 * Optional "Use my current location" item appears at the top of the list
 * when `enableCurrentLocation` is true; it asks for geolocation permission
 * on tap, then reverse-geocodes into a formatted address.
 */

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowUpLeft, Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface InAppPlaceLite {
  formatted_address: string;
  name?: string;
  geometry?: {
    location?: { lat: () => number; lng: () => number };
  };
  address_components?: google.maps.GeocoderAddressComponent[];
}

interface Suggestion {
  placeId: string;
  primary: string;
  secondary: string;
}

export interface InAppPlaceAutocompleteProps {
  /** Controlled value. Omit to use uncontrolled mode with `defaultValue`. */
  value?: string;
  /** Required when `value` is provided. */
  onInputChange?: (value: string) => void;
  /** Initial value for uncontrolled mode. */
  defaultValue?: string;
  onPlaceSelect: (place: InAppPlaceLite | null) => void;
  placeholder?: string;
  countryRestriction?: string | string[];
  className?: string;
  inputClassName?: string;
  /** Show a "Use my current location" suggestion at the top of the list. */
  enableCurrentLocation?: boolean;
  /** Visual style. `soft` = no border, transparent (for use inside cards). */
  variant?: 'default' | 'soft';
  /** Show the leading magnifier icon on `default` variant. */
  showIcon?: boolean;
  disabled?: boolean;
  id?: string;
}

const DEBOUNCE_MS = 250;

/** Wait until the Google Maps Places library is loaded. */
function whenPlacesReady(): Promise<typeof google.maps.places> {
  return new Promise((resolve, reject) => {
    const tick = () => {
      const places = (window as any).google?.maps?.places;
      if (places?.AutocompleteSuggestion) return resolve(places);
      return null;
    };
    if (tick() !== null) return;
    const interval = setInterval(() => {
      if (tick() !== null) clearInterval(interval);
    }, 200);
    setTimeout(() => {
      clearInterval(interval);
      const p = (window as any).google?.maps?.places;
      if (p?.AutocompleteSuggestion) resolve(p);
      else reject(new Error('Google Places library never loaded'));
    }, 10_000);
  });
}

export function InAppPlaceAutocomplete({
  value,
  onInputChange,
  defaultValue,
  onPlaceSelect,
  placeholder = 'Search for an address',
  countryRestriction,
  className,
  inputClassName,
  enableCurrentLocation = false,
  variant = 'default',
  showIcon = true,
  disabled = false,
  id,
}: InAppPlaceAutocompleteProps) {
  const reactId = useId();
  const inputId = id ?? `inapp-ac-${reactId}`;
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<string>(defaultValue ?? '');
  const currentValue = isControlled ? (value as string) : internalValue;
  const emit = useCallback(
    (next: string) => {
      if (!isControlled) setInternalValue(next);
      onInputChange?.(next);
    },
    [isControlled, onInputChange],
  );
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [geoBusy, setGeoBusy] = useState(false);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef(0);

  const includedRegionCodes = useMemo(() => {
    if (!countryRestriction) return undefined;
    return (Array.isArray(countryRestriction) ? countryRestriction : [countryRestriction]).map((c) =>
      c.toLowerCase(),
    );
  }, [countryRestriction]);

  // Close the dropdown when clicking / tapping outside.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);

  // ── Debounced predictions fetch ──────────────────────────────────────────
  const runFetch = useCallback(
    async (query: string) => {
      const seq = ++requestSeqRef.current;
      if (!query || query.trim().length < 2) {
        setSuggestions([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const places = await whenPlacesReady();
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new places.AutocompleteSessionToken();
        }
        const request: any = {
          input: query,
          sessionToken: sessionTokenRef.current,
        };
        if (includedRegionCodes) request.includedRegionCodes = includedRegionCodes;

        const { suggestions: raw } = await (places as any).AutocompleteSuggestion.fetchAutocompleteSuggestions(
          request,
        );
        if (seq !== requestSeqRef.current) return;

        const mapped: Suggestion[] = (raw ?? [])
          .map((s: any) => {
            const pp = s?.placePrediction;
            if (!pp) return null;
            const placeId: string | undefined = pp.placeId;
            const primary: string = pp?.mainText?.text ?? pp?.text?.text ?? '';
            const secondary: string = pp?.secondaryText?.text ?? '';
            if (!placeId || !primary) return null;
            return { placeId, primary, secondary };
          })
          .filter(Boolean) as Suggestion[];
        setSuggestions(mapped);
        setActiveIndex(0);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.warn('[InAppPlaceAutocomplete] fetch failed:', err);
        setSuggestions([]);
      } finally {
        if (seq === requestSeqRef.current) setLoading(false);
      }
    },
    [includedRegionCodes],
  );

  const handleChange = (next: string) => {
    emit(next);
    setOpen(true);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => runFetch(next), DEBOUNCE_MS);
  };

  // ── Resolve a placeId → full Place details and bubble up ────────────────
  const handlePick = async (s: Suggestion) => {
    setOpen(false);
    emit(s.secondary ? `${s.primary}, ${s.secondary}` : s.primary);
    try {
      const places = await whenPlacesReady();
      const place = new (places as any).Place({ id: s.placeId, requestedLanguage: 'en' });
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
      });
      const lite: InAppPlaceLite = {
        formatted_address: place.formattedAddress ?? `${s.primary}${s.secondary ? ', ' + s.secondary : ''}`,
        name: place.displayName ?? s.primary,
        geometry: place.location
          ? {
              location: {
                lat: () => place.location.lat(),
                lng: () => place.location.lng(),
              },
            }
          : undefined,
        address_components: place.addressComponents as any,
      };
      if (lite.formatted_address) emit(lite.formatted_address);
      onPlaceSelect(lite);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('[InAppPlaceAutocomplete] details failed:', err);
      onPlaceSelect({
        formatted_address: s.secondary ? `${s.primary}, ${s.secondary}` : s.primary,
        name: s.primary,
      });
    } finally {
      // Mint a new session token for the next typing session (billing best practice).
      sessionTokenRef.current = null;
    }
  };

  // ── "Use my current location" handler ───────────────────────────────────
  const handleUseCurrentLocation = () => {
    if (geoBusy) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onPlaceSelect(null);
      return;
    }
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const ll = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        let formatted = 'Current Location';
        try {
          const g = (window as any).google;
          if (g?.maps) {
            const geocoder = new g.maps.Geocoder();
            const res: any = await new Promise((resolve) =>
              geocoder.geocode({ location: ll }, (r: any, status: any) =>
                resolve(status === 'OK' && r?.[0] ? r[0] : null),
              ),
            );
            if (res?.formatted_address) formatted = res.formatted_address;
          }
        } catch {
          /* keep "Current Location" fallback */
        }
        emit(formatted);
        onPlaceSelect({
          formatted_address: formatted,
          name: formatted,
          geometry: { location: { lat: () => ll.lat, lng: () => ll.lng } },
        });
        setGeoBusy(false);
        setOpen(false);
      },
      () => {
        setGeoBusy(false);
        onPlaceSelect(null);
      },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 8_000 },
    );
  };

  // ── Keyboard navigation ────────────────────────────────────────────────
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      if (suggestions[activeIndex]) {
        e.preventDefault();
        handlePick(suggestions[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  const showCurrentLocationItem =
    enableCurrentLocation && open && (currentValue.trim().length === 0 || suggestions.length === 0 || !loading);

  return (
    <div ref={wrapperRef} className={cn('relative w-full', className)}>
      <div
        className={cn(
          'flex items-center gap-2 w-full transition-colors',
          variant === 'default'
            ? 'h-12 rounded-xl border border-input bg-background px-3 focus-within:border-primary'
            : 'rounded-xl px-0',
        )}
      >
        {variant === 'default' && showIcon && (
          <Search size={16} className="text-muted-foreground shrink-0" aria-hidden />
        )}
        <input
          id={inputId}
          type="search"
          inputMode="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          disabled={disabled}
          value={currentValue}
          placeholder={placeholder}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          // ↓ CRITICAL: 16px prevents iOS Safari auto-zoom on focus.
          style={{ fontSize: '16px' }}
          className={cn(
            'flex-1 min-w-0 bg-transparent outline-none placeholder:text-zinc-400 text-zinc-900 font-semibold',
            inputClassName,
          )}
        />
        {currentValue && !disabled && (
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              emit('');
              onPlaceSelect(null);
              setSuggestions([]);
              setOpen(true);
            }}
            className="shrink-0 size-7 rounded-full hover:bg-zinc-100 active:bg-zinc-200 flex items-center justify-center text-zinc-400"
            aria-label="Clear"
          >
            <X size={14} />
          </button>
        )}
        {loading && (
          <Loader2 size={14} className="animate-spin text-zinc-400 shrink-0" aria-hidden />
        )}
      </div>

      {open && (suggestions.length > 0 || showCurrentLocationItem || loading) && (
        <div
          className="absolute left-0 right-0 top-full mt-2 bg-white border border-zinc-100 rounded-2xl shadow-2xl shadow-black/15 overflow-hidden z-50 max-h-[340px] overflow-y-auto"
          role="listbox"
        >
          {showCurrentLocationItem && (
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={handleUseCurrentLocation}
              disabled={geoBusy}
              className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-primary/5 hover:bg-primary/5 transition-colors border-b border-zinc-100"
            >
              <div className="size-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                {geoBusy ? (
                  <Loader2 size={14} className="text-primary animate-spin" />
                ) : (
                  <LocateFixed size={14} className="text-primary" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-primary truncate">
                  {geoBusy ? 'Locating you…' : 'Use my current location'}
                </p>
                <p className="text-[10px] text-zinc-500 font-semibold uppercase tracking-widest">
                  GPS · Live
                </p>
              </div>
            </button>
          )}

          {loading && suggestions.length === 0 && (
            <div className="px-4 py-3 flex items-center gap-3 text-zinc-500">
              <Loader2 size={14} className="animate-spin" />
              <span className="text-[12px] font-semibold">Searching…</span>
            </div>
          )}

          {suggestions.map((s, i) => (
            <button
              key={s.placeId}
              type="button"
              role="option"
              aria-selected={i === activeIndex}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => handlePick(s)}
              onMouseEnter={() => setActiveIndex(i)}
              className={cn(
                'w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors border-b border-zinc-50 last:border-b-0 group',
                i === activeIndex ? 'bg-zinc-50' : 'bg-white hover:bg-zinc-50',
              )}
            >
              <div className="size-9 rounded-full bg-zinc-900 flex items-center justify-center shrink-0">
                <MapPin size={15} className="text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold text-zinc-900 truncate leading-tight">{s.primary}</p>
                {s.secondary && (
                  <p className="text-[11px] text-zinc-500 font-medium truncate mt-0.5">{s.secondary}</p>
                )}
              </div>
              <ArrowUpLeft
                size={16}
                className="text-zinc-300 group-hover:text-zinc-500 shrink-0 transition-colors"
                aria-hidden
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
