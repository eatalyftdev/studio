'use client';

import React from 'react';
import { InAppPlaceAutocomplete, type InAppPlaceLite } from '@/components/in-app-place-autocomplete';
import type { InputProps } from '@/components/ui/input';

export type PlaceLite = InAppPlaceLite;

interface LocationInputProps extends Omit<InputProps, 'value' | 'onChange'> {
  onPlaceSelect: (place: InAppPlaceLite | null) => void;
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
    <InAppPlaceAutocomplete
      onPlaceSelect={onPlaceSelect}
      defaultValue={defaultValue}
      placeholder={placeholder as string | undefined}
      className={className}
      disabled={disabled}
      id={id as string | undefined}
    />
  );
}
