'use client';

/**
 * InAppPlaceAutocomplete
 *
 * A keyboard-zoom-safe place picker for iOS + Android. Renders predictions
 * inside a custom in-app dropdown (NOT the Google web component or the
 * native browser address bar) so we get the same chrome on every device
 * and no page zoom when the keyboard opens.
 *
 * Dropdown direction — "drop-up" vs "drop-down":
 *   • Pass `dropUp={true}` to force the list above the input always.
 *   • Leave `dropUp` unset (default) to let the component auto-detect:
 *     on focus AND on every `visualViewport` resize (keyboard open/close),
 *     it measures the space below the input. If less than DROP_UP_THRESHOLD
 *     pixels remain, it switches to drop-up so the keyboard never covers
 *     the suggestion list.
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
  /**
   * Force the dropdown to open above the input instead of below.
   * When omitted, direction is auto-detected using visualViewport so the
   * keyboard never covers the suggestion list.
   */
  dropUp?: boolean;
}

const DEBOUNCE_MS       = 250;
/** If fewer than this many px remain below the input (in the visual viewport),
 *  the dropdown switches to drop-up automatically. */
const DROP_UP_THRESHOLD = 280;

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
  dropUp: dropUpProp,
}: InAppPlaceAutocompleteProps) {
  const reactId   = useId();
  const inputId   = id ?? `inapp-ac-${reactId}`;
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

  const [open,        setOpen]        = useState(false);
  const [loading,     setLoading]     = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [geoBusy,     setGeoBusy]     = useState(false);
  /** true = dropdown renders above the input */
  const [autoDropUp,  setAutoDropUp]  = useState(false);

  const wrapperRef       = useRef<HTMLDivElement>(null);
  const sessionTokenRef  = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const debounceRef      = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef    = useRef(0);

  const isDropUp = dropUpProp !== undefined ? dropUpProp : autoDropUp;

  /** Measure space below the input and set autoDropUp accordingly. */
  const measureDirection = useCallback(() => {
    if (dropUpProp !== undefined) return; // manual override — skip
    if (!wrapperRef.current) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const vvh  = (typeof window !== 'undefined' && window.visualViewport?.height)
      ? window.visualViewport.height
      : (typeof window !== 'undefined' ? window.innerHeight : 800);
    const spaceBelow = vvh - rect.bottom;
    setAutoDropUp(spaceBelow < DROP_UP_THRESHOLD);
  }, [dropUpProp]);

  const includedRegionCodes = useMemo(() => {
    if (!countryRestriction) return undefined;
    return (Array.isArray(countryRestriction) ? countryRestriction : [countryRestriction]).map((c) =>
      c.toLowerCase(),
    );
  }, [countryRestriction]);

  // ── Close dropdown on outside click / tap ───────────────────────────────
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);

  // ── Re-measure when keyboard opens / closes (visualViewport resize) ─────
  useEffect(() => {
    if (!open) return;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    vv.addEventListener('resize', measureDirection);
    vv.addEventListener('scroll', measureDirection);
    return () => {
      vv.removeEventListener('resize', measureDirection);
      vv.removeEventListener('scroll', measureDirection);
    };
  }, [open, measureDirection]);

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

  const handleFocus = () => {
    measureDirection();
    setOpen(true);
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
      console.warn('[InAppPlaceAutocomplete] details failed:', err);
      onPlaceSelect({
        formatted_address: s.secondary ? `${s.primary}, ${s.secondary}` : s.primary,
        name: s.primary,
      });
    } finally {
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

  const hasDropdownContent = suggestions.length > 0 || showCurrentLocationItem || loading;

  return (
    <div ref={wrapperRef} className={cn('relative w-full', className)}>
      {/* ── Input row ── */}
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
          onFocus={handleFocus}
          onKeyDown={onKeyDown}
          /* CRITICAL: 16px prevents iOS Safari auto-zoom on focus. */
          style={{ fontSize: '16px' }}
          className={cn(
            'flex-1 min-w-0 bg-transparent outline-none placeholder:text-zinc-400 dark:placeholder:text-zinc-500 text-zinc-900 dark:text-zinc-100 font-semibold',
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
            className="shrink-0 size-7 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 active:bg-zinc-200 flex items-center justify-center text-zinc-400"
            aria-label="Clear"
          >
            <X size={14} />
          </button>
        )}
        {loading && (
          <Loader2 size={14} className="animate-spin text-zinc-400 shrink-0" aria-hidden />
        )}
      </div>

      {/* ── Suggestion list ── */}
      {open && hasDropdownContent && (
        <div
          role="listbox"
          className={cn(
            'absolute left-0 right-0 z-[200]',
            'bg-white dark:bg-zinc-900',
            'border border-zinc-100 dark:border-zinc-700/60',
            'rounded-2xl shadow-2xl shadow-black/20',
            'overflow-hidden overflow-y-auto',
            'max-h-[260px]',
            /* Drop-up: anchor to the bottom of this div = top of the input */
            isDropUp
              ? 'bottom-[calc(100%+8px)]'
              : 'top-[calc(100%+8px)]',
          )}
        >
          {/* ── Drop-up visual indicator ── */}
          {isDropUp && (
            <div className="px-3 pt-2 pb-1 flex items-center gap-1.5 border-b border-zinc-100 dark:border-zinc-800">
              <div className="size-1.5 rounded-full bg-primary/60" />
              <p className="text-[9px] font-black uppercase tracking-[0.12em] text-zinc-400 dark:text-zinc-500">
                Results above keyboard
              </p>
            </div>
          )}

          {/* ── Current location ── */}
          {showCurrentLocationItem && (
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={handleUseCurrentLocation}
              disabled={geoBusy}
              className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-primary/5 hover:bg-primary/5 transition-colors border-b border-zinc-100 dark:border-zinc-800"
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
                <p className="text-[10px] text-zinc-500 dark:text-zinc-400 font-semibold uppercase tracking-widest">
                  GPS · Live
                </p>
              </div>
            </button>
          )}

          {/* ── Loading state ── */}
          {loading && suggestions.length === 0 && (
            <div className="px-4 py-3 flex items-center gap-3 text-zinc-500">
              <Loader2 size={14} className="animate-spin" />
              <span className="text-[12px] font-semibold">Searching…</span>
            </div>
          )}

          {/* ── Suggestion rows ── */}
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
                'w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors',
                'border-b border-zinc-50 dark:border-zinc-800 last:border-b-0 group',
                i === activeIndex
                  ? 'bg-zinc-50 dark:bg-zinc-800'
                  : 'bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800',
              )}
            >
              <div className="size-9 rounded-full bg-zinc-900 dark:bg-zinc-700 flex items-center justify-center shrink-0">
                <MapPin size={15} className="text-white" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-bold text-zinc-900 dark:text-zinc-100 truncate leading-tight">
                  {s.primary}
                </p>
                {s.secondary && (
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium truncate mt-0.5">
                    {s.secondary}
                  </p>
                )}
              </div>
              <ArrowUpLeft
                size={16}
                className="text-zinc-300 group-hover:text-zinc-500 dark:text-zinc-600 dark:group-hover:text-zinc-300 shrink-0 transition-colors"
                aria-hidden
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
