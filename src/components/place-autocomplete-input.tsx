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

export interface PlaceAutocompleteInputProps {
  onPlaceSelect: (place: PlaceLite | null) => void;
  defaultValue?: string;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  countryRestriction?: string | string[];
  types?: string[];
  showIcon?: boolean;
  disabled?: boolean;
  id?: string;
}

declare global {
  interface Window {
    google: typeof google;
  }
}

export function PlaceAutocompleteInput({
  onPlaceSelect,
  defaultValue = '',
  placeholder = 'Enter a location',
  className,
  inputClassName,
  countryRestriction,
  types,
  showIcon = true,
  disabled = false,
  id,
}: PlaceAutocompleteInputProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const elementRef = useRef<any>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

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

        const el = new places.PlaceAutocompleteElement(options);
        el.id = id || `place-ac-${Math.random().toString(36).slice(2)}`;

        if (placeholder) {
          el.setAttribute('placeholder', placeholder);
        }
        if (defaultValue) {
          el.setAttribute('value', defaultValue);
        }

        const handleSelect = async (event: any) => {
          try {
            const prediction = event.placePrediction;
            if (!prediction) {
              onPlaceSelect(null);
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
            onPlaceSelect(lite);
          } catch (err) {
            console.error('PlaceAutocompleteInput select failed', err);
            onPlaceSelect(null);
          }
        };

        el.addEventListener('gmp-select', handleSelect);

        container.innerHTML = '';
        container.appendChild(el);
        elementRef.current = el;
        return true;
      } catch (err) {
        console.error('Failed to init PlaceAutocompleteElement', err);
        return false;
      }
    };

    if (tryInit()) return;

    const interval = setInterval(() => {
      if (tryInit()) clearInterval(interval);
    }, 200);

    const timeout = setTimeout(() => clearInterval(interval), 10000);

    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
      if (elementRef.current) {
        try {
          elementRef.current.remove();
        } catch {}
        elementRef.current = null;
      }
      if (container) container.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={cn('relative w-full', className)}>
      {showIcon && (
        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground pointer-events-none z-10" />
      )}
      <div
        ref={containerRef}
        data-disabled={disabled}
        className={cn(
          'place-autocomplete-host w-full',
          showIcon && 'pl-10',
          inputClassName,
        )}
      />
    </div>
  );
}
