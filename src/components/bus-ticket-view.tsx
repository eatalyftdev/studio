'use client';

import React, { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Share } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { UnifiedBoardingPass } from '@/components/tickets/UnifiedBoardingPass';

interface BusTicketViewProps {
  data: {
    id: string;
    date: Date;
    status: string;
    customer: { name: string };
    from: string;
    to: string;
    busNumber?: string;
    busClass?: string;
    seatNumber?: string;
    price: number;
    logoUrl?: string;
    provider?: { name: string };
    agencyId?: string;
    stationId?: string;
    stationName?: string;
    stationLocation?: string;
    tripId?: string;
    paymentStatus?: string;
    mode?: 'bus' | 'flight';
  };
  onBack: () => void;
}

const getCityCode = (city: string) => {
  if (!city) return '???';
  const c = city.toLowerCase();
  if (c.includes('douala')) return 'DLA';
  if (c.includes('yaound')) return 'YDE';
  if (c.includes('bafoussam')) return 'BAF';
  if (c.includes('kribi')) return 'KRI';
  if (c.includes('bamenda')) return 'BDA';
  if (c.includes('limbe')) return 'LMB';
  return city.substring(0, 3).toUpperCase();
};

export default function BusTicketView({ data, onBack }: BusTicketViewProps) {
  const { toast } = useToast();

  const qrPayload = useMemo(
    () =>
      JSON.stringify({
        v: '2.0',
        bookingId: data.id,
        agencyId: data.agencyId || '',
        stationId: data.stationId || '',
        tripId: data.tripId || '',
        passenger: data.customer.name,
        from: data.from,
        to: data.to,
        seat: data.seatNumber || 'TBD',
        ts: data.date.getTime(),
      }),
    [data],
  );

  const handleShare = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'My EataLyft Boarding Pass',
          text: `Boarding pass for ${data.from} to ${data.to}`,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        toast({ title: 'Link Copied', description: 'Boarding pass URL secured.' });
      }
    } catch {
      toast({ title: 'Share unavailable' });
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-background pb-10">
      <header className="sticky top-0 z-40 flex items-center justify-between bg-background/80 px-4 py-4 backdrop-blur">
        <Button variant="ghost" size="icon" className="size-10 rounded-full bg-secondary/60" onClick={onBack}>
          <ArrowLeft size={20} />
        </Button>
        <h1 className="text-xs font-black uppercase tracking-[0.26em] text-foreground">Boarding Pass</h1>
        <Button variant="ghost" size="icon" className="size-10 rounded-full bg-secondary/60" onClick={handleShare}>
          <Share size={18} />
        </Button>
      </header>

      <main className="flex-1 px-5 py-2">
        <UnifiedBoardingPass
          mode={data.mode || 'bus'}
          ticketId={data.id}
          passengerName={data.customer.name}
          fromCity={data.from}
          fromCode={getCityCode(data.from)}
          toCity={data.to}
          toCode={getCityCode(data.to)}
          departureDate={data.date}
          serviceClass={data.busClass || 'Classic'}
          seatNumber={data.seatNumber || 'TBD'}
          carrierName={data.provider?.name}
          carrierLogoUrl={data.logoUrl}
          stationOrTerminal={
            data.stationName
              ? `${data.stationName}${data.stationLocation ? ` · ${data.stationLocation}` : ''}`
              : undefined
          }
          status={data.status}
          qrValue={qrPayload}
          priceXaf={data.price}
        />
      </main>
    </div>
  );
}