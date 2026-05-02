'use client';

/**
 * @fileOverview EataLyft — LocationMessage
 *
 * Renders a compact map preview card for a shared location.
 * - Uses Google Maps Static API if key is available
 * - Falls back to OpenStreetMap static tiles
 * - Tapping opens the full map in a new tab
 */

import React from 'react';
import { MapPin, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LocationMessageProps {
  lat: number;
  lng: number;
  isMine: boolean;
  label?: string;
}

export function LocationMessage({ lat, lng, isMine, label }: LocationMessageProps) {
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;

  const mapUrl = apiKey
    ? `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=15&size=280x140&scale=2&markers=color:red%7C${lat},${lng}&key=${apiKey}`
    : `https://staticmap.openstreetmap.de/staticmap.php?center=${lat},${lng}&zoom=15&size=280x140&markers=${lat},${lng},ol-marker-red`;

  const mapsLink = `https://maps.google.com/?q=${lat},${lng}`;

  return (
    <a
      href={mapsLink}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'block rounded-2xl overflow-hidden min-w-[200px] max-w-[280px] group border transition-all hover:border-primary/40',
        isMine ? 'border-white/20' : 'border-border/40'
      )}
    >
      {/* Map preview */}
      <div className="relative">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={mapUrl}
          alt="Shared location"
          width={280}
          height={140}
          className="w-full h-[120px] object-cover block"
          loading="lazy"
        />
        {/* Overlay on hover */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
          <div className="bg-white/90 rounded-full px-3 py-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-foreground">
            <ExternalLink size={10} />
            Open Map
          </div>
        </div>
      </div>

      {/* Caption */}
      <div className={cn(
        'flex items-center gap-2 px-3 py-2',
        isMine ? 'bg-primary/80' : 'bg-secondary/60'
      )}>
        <MapPin size={12} className={cn(isMine ? 'text-white' : 'text-primary')} />
        <span className={cn(
          'text-[10px] font-black uppercase tracking-widest truncate',
          isMine ? 'text-white/90' : 'text-foreground/80'
        )}>
          {label || `${lat.toFixed(5)}, ${lng.toFixed(5)}`}
        </span>
      </div>
    </a>
  );
}
