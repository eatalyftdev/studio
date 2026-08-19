'use client';

/**
 * InAppPlaceAutocomplete
 *
 * A keyboard-zoom-safe place picker for iOS + Android. Renders predictions
 * inside a custom in-app dropdown (NOT the Google web component or the
 * native browser address bar) so we get the same chrome on every device
 * and no page zoom when the keyboard opens.
 *
 * ── Autocomplete strategy ─────────────────────────────────────────────────
 * 1. Tries the new Places API (AutocompleteSuggestion) via importLibrary
 * 2. Falls back to the legacy AutocompleteService (getPlacePredictions)
 *    which works with any key that has the Places API enabled, regardless
 *    of whether `libraries:['places']` was pre-loaded or not.
 *
 * ── Drop-up detection ─────────────────────────────────────────────────────
 * Pass `dropUp={true}` to force the list above the input always.
 * Without it, auto-detect fires on every focus + visualViewport resize:
 * if fewer than DROP_UP_THRESHOLD px remain below the input (keyboard is
 * likely open), the list pivots upward so the keyboard never covers it.
 *
 * ── iOS zoom prevention ───────────────────────────────────────────────────
 * `font-size: 16px` is forced inline — Mobile Safari zooms any input
 * whose computed font-size is < 16px.
 */

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Loader2, LocateFixed, MapPin, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import RippleSpinner from '@/components/shadcn-space/spinner/spinner-09';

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
  value?: string;
  onInputChange?: (value: string) => void;
  defaultValue?: string;
  onPlaceSelect: (place: InAppPlaceLite | null) => void;
  placeholder?: string;
  countryRestriction?: string | string[];
  className?: string;
  inputClassName?: string;
  enableCurrentLocation?: boolean;
  variant?: 'default' | 'soft';
  showIcon?: boolean;
  disabled?: boolean;
  id?: string;
  /**
   * Force drop-up (list above the input). When omitted, auto-detected via
   * visualViewport so the keyboard never covers the list.
   */
  dropUp?: boolean;
}

const DEBOUNCE_MS       = 250;
const DROP_UP_THRESHOLD = 280;

type PlacesApiType = 'new' | 'legacy' | null;

interface PlacesReadyResult {
  type: PlacesApiType;
  lib: any;
}

/**
 * Resolves the Google Places library, preferring the new AutocompleteSuggestion
 * API and falling back to the legacy AutocompleteService.
 */
async function whenPlacesReady(): Promise<PlacesReadyResult> {
  // ── Fast path: new API already on the page ─────────────────────────────
  const existing = (window as any).google?.maps?.places;
  if (existing?.AutocompleteSuggestion) return { type: 'new', lib: existing };
  if (existing?.AutocompleteService)    return { type: 'legacy', lib: existing };

  // ── Dynamic importLibrary (works without pre-loading `places`) ─────────
  const g = (window as any).google?.maps;
  if (g?.importLibrary) {
    try {
      const lib = await g.importLibrary('places');
      if ((lib as any)?.AutocompleteSuggestion) return { type: 'new',    lib };
      if ((lib as any)?.AutocompleteService)    return { type: 'legacy', lib };
    } catch {
      // fall through to polling
    }
  }

  // ── Polling fallback (~10 s max) ────────────────────────────────────────
  return new Promise<PlacesReadyResult>((resolve, reject) => {
    const interval = setInterval(() => {
      const p = (window as any).google?.maps?.places;
      if (p?.AutocompleteSuggestion) { clearInterval(interval); resolve({ type: 'new',    lib: p }); }
      else if (p?.AutocompleteService) { clearInterval(interval); resolve({ type: 'legacy', lib: p }); }
    }, 250);
    setTimeout(() => {
      clearInterval(interval);
      const p = (window as any).google?.maps?.places;
      if (p?.AutocompleteSuggestion)   resolve({ type: 'new',    lib: p });
      else if (p?.AutocompleteService) resolve({ type: 'legacy', lib: p });
      else reject(new Error('[InAppPlaceAutocomplete] Google Places library never loaded'));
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

  const [open,        setOpen]       = useState(false);
  const [loading,     setLoading]    = useState(false);
  const [suggestions, setSuggestions]= useState<Suggestion[]>([]);
  const [activeIndex, setActiveIndex]= useState(0);
  const [geoBusy,     setGeoBusy]    = useState(false);
  const [autoDropUp,  setAutoDropUp] = useState(false);

  const wrapperRef      = useRef<HTMLDivElement>(null);
  const sessionTokenRef = useRef<any>(null);
  const debounceRef     = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef   = useRef(0);

  const isDropUp = dropUpProp !== undefined ? dropUpProp : autoDropUp;

  const measureDirection = useCallback(() => {
    if (dropUpProp !== undefined) return;
    if (!wrapperRef.current) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const vvh  = (typeof window !== 'undefined' && window.visualViewport?.height)
      ? window.visualViewport.height
      : (typeof window !== 'undefined' ? window.innerHeight : 800);
    setAutoDropUp(vvh - rect.bottom < DROP_UP_THRESHOLD);
  }, [dropUpProp]);

  const includedRegionCodes = useMemo(() => {
    if (!countryRestriction) return undefined;
    return (Array.isArray(countryRestriction) ? countryRestriction : [countryRestriction])
      .map((c) => c.toLowerCase());
  }, [countryRestriction]);

  // Close on outside pointer
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);

  // Re-measure when keyboard opens / closes
  useEffect(() => {
    if (!open) return;
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    vv.addEventListener('resize',  measureDirection);
    vv.addEventListener('scroll',  measureDirection);
    return () => {
      vv.removeEventListener('resize',  measureDirection);
      vv.removeEventListener('scroll',  measureDirection);
    };
  }, [open, measureDirection]);

  // ── Debounced predictions fetch ──────────────────────────────────────────
  const runFetch = useCallback(
    async (q: string) => {
      const seq = ++requestSeqRef.current;
      if (!q || q.trim().length < 2) { setSuggestions([]); setLoading(false); return; }
      setLoading(true);
      try {
        const { type, lib: places } = await whenPlacesReady();

        if (type === 'new') {
          // ── New Places API (AutocompleteSuggestion) ──────────────────────
          if (!sessionTokenRef.current) {
            sessionTokenRef.current = new places.AutocompleteSessionToken();
          }
          const req: any = { input: q, sessionToken: sessionTokenRef.current };
          if (includedRegionCodes) req.includedRegionCodes = includedRegionCodes;
          const { suggestions: raw } = await (places as any).AutocompleteSuggestion
            .fetchAutocompleteSuggestions(req);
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
        } else {
          // ── Legacy Places API (AutocompleteService) ──────────────────────
          const svc = new places.AutocompleteService();
          const req: any = { input: q };
          if (includedRegionCodes?.length) {
            req.componentRestrictions = { country: includedRegionCodes };
          }
          const preds: any[] = await new Promise((resolve) => {
            svc.getPlacePredictions(req, (results: any[], status: string) => {
              resolve(status === 'OK' && results ? results : []);
            });
          });
          if (seq !== requestSeqRef.current) return;
          const mapped: Suggestion[] = (preds ?? [])
            .map((p: any) => ({
              placeId:   p.place_id,
              primary:   p.structured_formatting?.main_text ?? p.description ?? '',
              secondary: p.structured_formatting?.secondary_text ?? '',
            }))
            .filter((s) => s.placeId && s.primary);
          setSuggestions(mapped);
          setActiveIndex(0);
        }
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
    if (currentValue.trim().length >= 2) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => runFetch(currentValue), DEBOUNCE_MS);
    }
  };

  // ── Resolve placeId → full details ──────────────────────────────────────
  const handlePick = async (s: Suggestion) => {
    setOpen(false);
    emit(s.secondary ? `${s.primary}, ${s.secondary}` : s.primary);
    try {
      const { type, lib: places } = await whenPlacesReady();

      if (type === 'new') {
        // ── New API: Place.fetchFields ─────────────────────────────────────
        const place = new (places as any).Place({ id: s.placeId, requestedLanguage: 'en' });
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
        });
        const lite: InAppPlaceLite = {
          formatted_address: place.formattedAddress ?? `${s.primary}${s.secondary ? ', ' + s.secondary : ''}`,
          name: place.displayName ?? s.primary,
          geometry: place.location
            ? { location: { lat: () => place.location.lat(), lng: () => place.location.lng() } }
            : undefined,
          address_components: place.addressComponents as any,
        };
        if (lite.formatted_address) emit(lite.formatted_address);
        onPlaceSelect(lite);
      } else {
        // ── Legacy API: PlacesService.getDetails ──────────────────────────
        const el  = document.createElement('div');
        const svc = new places.PlacesService(el);
        svc.getDetails(
          { placeId: s.placeId, fields: ['name', 'formatted_address', 'geometry', 'address_components'] },
          (result: any, status: string) => {
            if (status === 'OK' && result) {
              const lite: InAppPlaceLite = {
                formatted_address: result.formatted_address ?? `${s.primary}${s.secondary ? ', ' + s.secondary : ''}`,
                name: result.name ?? s.primary,
                geometry: result.geometry
                  ? { location: { lat: () => result.geometry.location.lat(), lng: () => result.geometry.location.lng() } }
                  : undefined,
                address_components: result.address_components,
              };
              if (lite.formatted_address) emit(lite.formatted_address);
              onPlaceSelect(lite);
            } else {
              onPlaceSelect({
                formatted_address: s.secondary ? `${s.primary}, ${s.secondary}` : s.primary,
                name: s.primary,
              });
            }
          },
        );
      }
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

  // ── Current location ─────────────────────────────────────────────────────
  const handleUseCurrentLocation = () => {
    if (geoBusy || typeof navigator === 'undefined' || !navigator.geolocation) {
      onPlaceSelect(null); return;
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
        } catch { /* keep fallback */ }
        emit(formatted);
        onPlaceSelect({
          formatted_address: formatted,
          name: formatted,
          geometry: { location: { lat: () => ll.lat, lng: () => ll.lng } },
        });
        setGeoBusy(false);
        setOpen(false);
      },
      () => { setGeoBusy(false); onPlaceSelect(null); },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 8_000 },
    );
  };

  // ── Keyboard navigation ─────────────────────────────────────────────────
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) return;
    if (e.key === 'ArrowDown')       { e.preventDefault(); setActiveIndex(i => Math.min(i + 1, suggestions.length - 1)); }
    else if (e.key === 'ArrowUp')    { e.preventDefault(); setActiveIndex(i => Math.max(0, i - 1)); }
    else if (e.key === 'Enter')      { if (suggestions[activeIndex]) { e.preventDefault(); handlePick(suggestions[activeIndex]); } }
    else if (e.key === 'Escape')     { setOpen(false); }
  };

  const showCurrentLocationItem =
    enableCurrentLocation && open && (currentValue.trim().length === 0 || suggestions.length === 0 || !loading);
  const hasContent = suggestions.length > 0 || showCurrentLocationItem || loading;

  return (
    <div ref={wrapperRef} className={cn('relative w-full', className)}>
      {/* ── Input row ── */}
      <div className={cn(
        'flex items-center gap-2 w-full transition-colors',
        variant === 'default'
          ? 'h-14 rounded-2xl border border-border/50 bg-muted/40 px-4 shadow-sm transition-all focus-within:border-primary/30 focus-within:bg-background focus-within:ring-4 focus-within:ring-primary/5'
          : 'rounded-xl px-0',
      )}>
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
          style={{ fontSize: '16px' }}
          className={cn(
            'flex-1 min-w-0 bg-transparent outline-none font-medium tracking-tight',
            'placeholder:text-muted-foreground text-foreground',
            inputClassName,
          )}
        />
        {currentValue && !disabled && (
          <button
            type="button"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => { emit(''); onPlaceSelect(null); setSuggestions([]); setOpen(true); }}
            className="shrink-0 size-7 rounded-full hover:bg-secondary flex items-center justify-center text-muted-foreground"
            aria-label="Clear"
          >
            <X size={14} />
          </button>
        )}
        {loading && (
          <RippleSpinner size="sm" className="size-5 text-primary shrink-0" aria-label="Loading location suggestions" />
        )}
      </div>

      {/* ── Suggestion dropdown ── */}
      {open && hasContent && (
        <div
          role="listbox"
          className={cn(
            'absolute left-0 right-0 z-[200]',
            'bg-popover/95 border border-border/50',
            'rounded-2xl overflow-hidden overflow-y-auto',
            'shadow-2xl shadow-black/15 ring-1 ring-black/5 backdrop-blur-xl',
            'max-h-[260px]',
            isDropUp ? 'bottom-[calc(100%+8px)]' : 'top-[calc(100%+8px)]',
          )}
        >
          {/* Drop-up indicator strip */}
          {isDropUp && (
            <div className="px-4 pt-2.5 pb-1.5 flex items-center gap-2 border-b border-border/40">
              <div className="size-1.5 rounded-full bg-primary animate-pulse" />
              <p className="text-[9px] font-black uppercase tracking-[0.15em] text-muted-foreground">
                Suggestions above keyboard
              </p>
            </div>
          )}

          {/* Current location row */}
          {showCurrentLocationItem && (
            <button
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={handleUseCurrentLocation}
              disabled={geoBusy}
              className="w-full flex items-center gap-3 px-4 py-3.5 text-left
                hover:bg-primary/5 active:bg-primary/10 transition-colors
                border-b border-border/40 group"
            >
              <div className="size-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                {geoBusy
                  ? <Loader2 size={14} className="text-primary animate-spin" />
                  : <LocateFixed size={14} className="text-primary" />
                }
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-black text-primary truncate tracking-tight">
                  {geoBusy ? 'Locating you…' : 'Use my current location'}
                </p>
                <p className="text-[9px] text-muted-foreground font-bold uppercase tracking-[0.15em] mt-0.5">
                  GPS · Live
                </p>
              </div>
            </button>
          )}

          {/* Loading state */}
          {loading && suggestions.length === 0 && (
            <div className="px-4 py-4 flex items-center gap-3 text-muted-foreground">
              <Loader2 size={14} className="animate-spin text-primary" />
              <span className="text-[12px] font-bold">Searching…</span>
            </div>
          )}

          {/* Suggestion rows */}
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
                'w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors group',
                'border-b border-border/30 last:border-b-0',
                i === activeIndex
                  ? 'bg-primary/5'
                  : 'hover:bg-secondary/60',
              )}
            >
              {/* Icon */}
              <div className={cn(
                'size-9 rounded-xl flex items-center justify-center shrink-0 transition-colors',
                i === activeIndex
                  ? 'bg-primary text-white'
                  : 'bg-secondary text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary',
              )}>
                <MapPin size={14} />
              </div>

              {/* Text */}
              <div className="min-w-0 flex-1">
                <p className={cn(
                  'text-[13px] font-black tracking-tight truncate leading-tight',
                  i === activeIndex ? 'text-foreground' : 'text-foreground',
                )}>
                  {s.primary}
                </p>
                {s.secondary && (
                  <p className="text-[10px] text-muted-foreground font-medium truncate mt-0.5">
                    {s.secondary}
                  </p>
                )}
              </div>

              {/* Arrow indicator */}
              <ArrowUpRight
                size={14}
                className={cn(
                  'shrink-0 transition-all',
                  i === activeIndex
                    ? 'text-primary'
                    : 'text-muted-foreground/40 group-hover:text-primary/60',
                )}
                aria-hidden
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
