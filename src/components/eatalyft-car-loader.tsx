'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';

interface EatalyftCarLoaderProps {
  className?: string;
  size?: number;
  /** When true, the car cruises in place (gentle bob); otherwise it drives across the track. */
  inPlace?: boolean;
  showRoad?: boolean;
  label?: string;
}

/**
 * EatalyftCarLoader — branded animated car used during driver matching and on the booking page.
 * Pure CSS animation (uses keyframes registered in tailwind.config.ts: car-drive, car-cruise, road-scroll).
 */
export function EatalyftCarLoader({
  className,
  size = 140,
  inPlace = false,
  showRoad = true,
  label,
}: EatalyftCarLoaderProps) {
  return (
    <div className={cn('relative flex flex-col items-center justify-center w-full', className)}>
      <div className="relative w-full overflow-hidden" style={{ height: size }}>
        {/* Glow halo */}
        <div className="absolute inset-x-0 bottom-2 mx-auto h-3 bg-primary/30 blur-2xl rounded-full" style={{ width: size * 0.9 }} />

        {/* The car */}
        <div
          className={cn(
            'absolute bottom-2 will-change-transform',
            inPlace
              ? 'left-1/2 -translate-x-1/2 animate-car-cruise'
              : 'left-0 animate-car-drive'
          )}
          style={{ width: size, height: size * 0.55 }}
        >
          <Image
            src="/eatalyft-car.png"
            alt="EataLyft Car"
            width={size}
            height={size * 0.55}
            priority
            className="object-contain drop-shadow-2xl select-none"
            style={{ width: size, height: size * 0.55 }}
          />
        </div>
      </div>

      {showRoad && (
        <div
          className="w-full h-1 rounded-full bg-foreground/10 relative overflow-hidden"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, currentColor 0 12px, transparent 12px 24px)',
            color: 'hsl(var(--primary) / 0.5)',
            backgroundSize: '40px 100%',
          }}
        >
          <div className="absolute inset-0 animate-road-scroll" style={{
            backgroundImage: 'repeating-linear-gradient(90deg, hsl(var(--primary) / 0.6) 0 12px, transparent 12px 24px)',
            backgroundSize: '40px 100%',
          }} />
        </div>
      )}

      {label && (
        <p className="mt-3 text-[10px] font-black uppercase tracking-[0.3em] text-primary/80">
          {label}
        </p>
      )}
    </div>
  );
}

export default EatalyftCarLoader;
