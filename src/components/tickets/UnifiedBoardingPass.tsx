'use client';

import React from 'react';
import { Bus, Plane, QrCode, ShieldCheck, MapPin } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

export interface UnifiedBoardingPassProps {
  mode?: 'bus' | 'flight';
  ticketId: string;
  passengerName: string;
  fromCity: string;
  fromCode: string;
  toCity: string;
  toCode: string;
  departureDate: Date;
  serviceClass?: string;
  seatNumber?: string;
  carrierName?: string;
  carrierLogoUrl?: string;
  stationOrTerminal?: string;
  status?: string;
  qrValue?: string;
  priceXaf?: number;
}

export function UnifiedBoardingPass({
  mode = 'bus',
  ticketId,
  passengerName,
  fromCity,
  fromCode,
  toCity,
  toCode,
  departureDate,
  serviceClass = 'Classic',
  seatNumber = 'TBD',
  carrierName,
  carrierLogoUrl,
  stationOrTerminal,
  status = 'scheduled',
  qrValue,
  priceXaf,
}: UnifiedBoardingPassProps) {
  const isFlight = mode === 'flight';
  const ModeIcon = isFlight ? Plane : Bus;
  const heroBanner = isFlight
    ? '/images/services/travel-flights.jpg'
    : '/images/services/bus-fleet-hero.jpg';
  const qrPayload = qrValue || JSON.stringify({ v: '2.0', mode, ticketId, passengerName, fromCode, toCode, seatNumber });

  return (
    <article className="mx-auto w-full max-w-sm select-none drop-shadow-[0_24px_48px_rgba(15,23,42,0.18)]">
      {/* TOP WHITE PASS SECTION */}
      <div className="relative overflow-hidden rounded-t-[2rem] bg-white px-6 pb-6 pt-6 text-slate-900">
        {/* Header: Carrier Logo / Mode Badge + Travel Tag */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-10 items-center justify-center overflow-hidden rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-100">
              {carrierLogoUrl ? (
                <img src={carrierLogoUrl} alt={carrierName || 'Carrier'} className="h-full w-full object-contain p-1" />
              ) : (
                <ModeIcon className="size-5" />
              )}
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-rose-600">
                {isFlight ? 'EataLyft Air' : 'EataLyft Express'}
              </p>
              <p className="text-xs font-extrabold text-slate-800">
                {carrierName || (isFlight ? 'Verified Airline Partner' : 'Intercity Coach Partner')}
              </p>
            </div>
          </div>

          <span
            className={cn(
              'rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-widest',
              status === 'cancelled'
                ? 'bg-red-100 text-red-700'
                : status === 'completed'
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-slate-900 text-white',
            )}
          >
            {status}
          </span>
        </div>

        {/* Visual Banner Strip */}
        <div className="relative mt-4 h-28 w-full overflow-hidden rounded-2xl bg-slate-100">
          <img src={heroBanner} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-slate-950/15 to-transparent" />
          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white">
            <span className="text-[10px] font-black uppercase tracking-[0.2em]">
              {isFlight ? 'Boarding Pass' : 'Coach Boarding Pass'}
            </span>
            {priceXaf ? (
              <span className="rounded-lg bg-white/20 px-2 py-0.5 text-[10px] font-extrabold backdrop-blur">
                {priceXaf.toLocaleString()} XAF
              </span>
            ) : null}
          </div>
        </div>

        {/* Route Row: FROM -> Icon -> TO */}
        <div className="mt-5 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">From</p>
            <p className="mt-0.5 text-3xl font-black tracking-tight text-slate-950">{fromCode}</p>
            <p className="max-w-[105px] truncate text-xs font-semibold text-slate-500">{fromCity}</p>
          </div>

          <div className="flex flex-1 flex-col items-center px-3">
            <div className="flex size-9 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <ModeIcon className="size-4" />
            </div>
            <div className="mt-1.5 flex w-full items-center gap-1">
              <span className="size-1.5 rounded-full bg-rose-600" />
              <div className="h-[1.5px] flex-1 border-t border-dashed border-slate-300" />
              <span className="size-1.5 rounded-full bg-slate-900" />
            </div>
          </div>

          <div className="text-right">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">To</p>
            <p className="mt-0.5 text-3xl font-black tracking-tight text-slate-950">{toCode}</p>
            <p className="max-w-[105px] truncate text-xs font-semibold text-slate-500">{toCity}</p>
          </div>
        </div>

        {/* Metadata Grid: DATE · TIME · CLASS */}
        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Date</p>
            <p className="mt-0.5 text-xs font-black text-slate-900">{format(departureDate, 'dd MMM yyyy')}</p>
          </div>
          <div className="text-center">
            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Time</p>
            <p className="mt-0.5 text-xs font-black text-slate-900">{format(departureDate, 'hh:mm a')}</p>
          </div>
          <div className="text-right">
            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Class</p>
            <p className="mt-0.5 text-xs font-black uppercase text-slate-900">{serviceClass}</p>
          </div>
        </div>

        {stationOrTerminal ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
            <MapPin className="size-3.5 shrink-0 text-rose-600" />
            <span className="truncate font-semibold">{stationOrTerminal}</span>
          </div>
        ) : null}
      </div>

      {/* PERFORATED TEAR-OFF DIVIDER WITH SIDE CUTOUT NOTCHES */}
      <div className="relative flex items-center bg-gradient-to-r from-[#991b1b] to-[#dc2626]">
        <span aria-hidden="true" className="-ml-3.5 size-7 rounded-full bg-background" />
        <div className="mx-2 flex-1 border-t-2 border-dashed border-white/45" />
        <span aria-hidden="true" className="-mr-3.5 size-7 rounded-full bg-background" />
      </div>

      {/* BOTTOM TEAR-OFF STUB WITH QR & BARCODE */}
      <div className="rounded-b-[2rem] bg-gradient-to-br from-[#991b1b] via-[#b91c1c] to-[#7f1d1d] px-6 pb-6 pt-5 text-white">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-2.5">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-widest text-white/65">Passenger</p>
              <p className="truncate text-sm font-black uppercase tracking-tight">{passengerName}</p>
            </div>
            <div className="flex items-center gap-4">
              <div>
                <p className="text-[9px] font-bold uppercase tracking-widest text-white/65">Ticket ID</p>
                <p className="font-mono text-xs font-bold tracking-wider">{ticketId.slice(0, 14).toUpperCase()}</p>
              </div>
              <div>
                <p className="text-[9px] font-bold uppercase tracking-widest text-white/65">Seat</p>
                <p className="text-sm font-black">{seatNumber}</p>
              </div>
            </div>
          </div>

          <div className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-md">
            <img
              alt="Boarding Pass QR"
              src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(qrPayload)}&color=111827&bgcolor=ffffff`}
              className="h-full w-full object-contain"
            />
          </div>
        </div>

        {/* Clean Vector Barcode Strip */}
        <div className="mt-4 flex flex-col items-center border-t border-white/15 pt-3">
          <div className="flex h-7 w-full items-stretch justify-between gap-[2px] opacity-90" aria-hidden="true">
            {Array.from({ length: 42 }).map((_, idx) => (
              <span
                key={idx}
                className="bg-white"
                style={{ width: idx % 3 === 0 ? '3px' : idx % 2 === 0 ? '1.5px' : '2px' }}
              />
            ))}
          </div>
          <p className="mt-1.5 flex items-center gap-1 text-[9px] font-black uppercase tracking-[0.24em] text-white/80">
            <ShieldCheck className="size-3" /> Verified EataLyft Pass
          </p>
        </div>
      </div>
    </article>
  );
}