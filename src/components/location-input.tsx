'use client';

import React from 'react';
import { PlaceAutocompleteInput, type PlaceLite } from '@/components/place-autocomplete-input';
import type { InputProps } from '@/components/ui/input';

interface LocationInputProps extends Omit<InputProps, 'value' | 'onChange'> {
  onPlaceSelect: (place: PlaceLite | null) => void;
  defaultValue?: string;
}

export function LocationInput({
  onPlaceSelect,
  defaultValue,
  placeholder,
  className,
  disabled,
  id,
}: LocationInputProps) {
  return (
    <PlaceAutocompleteInput
      onPlaceSelect={onPlaceSelect}
      defaultValue={defaultValue}
      placeholder={placeholder as string | undefined}
      className={className}
      disabled={disabled}
      id={id as string | undefined}
      types={['address']}
    />
  );
}
