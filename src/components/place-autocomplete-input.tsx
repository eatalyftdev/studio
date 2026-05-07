'use client';

import React, { useEffect, useRef } from 'react';
import { MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface PlaceLite {
  formatted_address?: string;
  name?: string;
  geometry?: {
    location?: {
      lat: () => number;
      lng: () => number;
    };
  };
  address_components?: google.maps.GeocoderAddressComponent[];
}

export type PlaceAutocompleteVariant = 'default' | 'inline' | 'soft';

export interface PlaceAutocompleteInputProps {
  onPlaceSelect: (place: PlaceLite | null) => void;
  onInputChange?: (value: string) => void;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  countryRestriction?: string | string[];
  types?: string[];
  showIcon?: boolean;
  disabled?: boolean;
  id?: string;
  /**
   * Visual style:
   * - default: bordered input matching shadcn <Input/>
   * - inline: transparent, no border (for use inside cards)
   * - soft: rounded-2xl tinted background (for parcel-style cards)
   */
  variant?: PlaceAutocompleteVariant;
}

declare global {
  interface Window {
    google: typeof google;
  }
}

export function PlaceAutocompleteInput({
  onPlaceSelect,
  onInputChange,
  value,
  defaultValue = '',
  placeholder = 'Enter a location',
  className,
  inputClassName,
  countryRestriction,
  types,
  showIcon = true,
  disabled = false,
  id,
  variant = 'default',
}: PlaceAutocompleteInputProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const elementRef = useRef<any>(null);
  const onPlaceSelectRef = useRef(onPlaceSelect);
  const onInputChangeRef = useRef(onInputChange);

  useEffect(() => {
    onPlaceSelectRef.current = onPlaceSelect;
    onInputChangeRef.current = onInputChange;
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cleanup: (() => void) | null = null;

    const tryInit = () => {
      const places = (window as any).google?.maps?.places;
      if (!places?.PlaceAutocompleteElement) return false;

      try {
        const options: any = {};
        if (countryRestriction) {
          const codes = Array.isArray(countryRestriction)
            ? countryRestriction
            : [countryRestriction];
          options.includedRegionCodes = codes.map((c) => c.toLowerCase());
        }
        if (types && types.length > 0) {
          options.types = types;
        }

        const el: any = new places.PlaceAutocompleteElement(options);
        el.id = id || `place-ac-${Math.random().toString(36).slice(2)}`;

        if (placeholder) {
          el.setAttribute('placeholder', placeholder);
        }
        const initial = value ?? defaultValue;
        if (initial) {
          try { el.value = initial; } catch {}
          el.setAttribute('value', initial);
        }

        const handleSelect = async (event: any) => {
          try {
            const prediction = event.placePrediction;
            if (!prediction) {
              onPlaceSelectRef.current?.(null);
              return;
            }
            const place = prediction.toPlace();
            await place.fetchFields({
              fields: ['displayName', 'formattedAddress', 'location', 'addressComponents'],
            });

            const lite: PlaceLite = {
              formatted_address: place.formattedAddress || undefined,
              name: place.displayName || undefined,
              geometry: place.location
                ? {
                    location: {
                      lat: () => place.location!.lat(),
                      lng: () => place.location!.lng(),
                    },
                  }
                : undefined,
              address_components: place.addressComponents as any,
            };
            onPlaceSelectRef.current?.(lite);
          } catch (err) {
            console.error('PlaceAutocompleteInput select failed', err);
            onPlaceSelectRef.current?.(null);
          }
        };

        const handleInput = (e: any) => {
          const v = (e?.target?.value ?? el.value ?? '') as string;
          onInputChangeRef.current?.(v);
        };

        el.addEventListener('gmp-select', handleSelect);
        el.addEventListener('input', handleInput);

        container.innerHTML = '';
        container.appendChild(el);
        elementRef.current = el;

        cleanup = () => {
          try {
            el.removeEventListener('gmp-select', handleSelect);
            el.removeEventListener('input', handleInput);
            el.remove();
          } catch {}
          elementRef.current = null;
        };
        return true;
      } catch (err) {
        console.error('Failed to init PlaceAutocompleteElement', err);
        return false;
      }
    };

    if (!tryInit()) {
      const interval = setInterval(() => {
        if (tryInit()) clearInterval(interval);
      }, 200);
      const timeout = setTimeout(() => clearInterval(interval), 10000);
      return () => {
        clearInterval(interval);
        clearTimeout(timeout);
        cleanup?.();
        if (container) container.innerHTML = '';
      };
    }

    return () => {
      cleanup?.();
      if (container) container.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external `value` changes into the element (controlled-ish).
  // CRITICAL: skip sync while the user is focused/typing — overwriting the
  // web-component's internal input mid-keystroke breaks typing entirely
  // (which is what was happening on the parcel page pickup/dropoff fields).
  useEffect(() => {
    const el = elementRef.current;
    if (!el || value === undefined) return;
    const active = (typeof document !== 'undefined' ? document.activeElement : null) as Node | null;
    const isFocusedHere =
      el === active ||
      (typeof (el as any).contains === 'function' && (el as any).contains(active));
    if (isFocusedHere) return;
    try {
      if (el.value !== value) el.value = value;
    } catch {}
  }, [value]);

  return (
    <div className={cn('relative w-full', className)}>
      {showIcon && (
        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground pointer-events-none z-10" />
      )}
      <div
        ref={containerRef}
        data-disabled={disabled}
        data-variant={variant}
        className={cn(
          'place-autocomplete-host w-full',
          showIcon && variant === 'default' && 'pl-10',
          inputClassName,
        )}
      />
    </div>
  );
}
