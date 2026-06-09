'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  XCircle, ArrowLeft, RefreshCw, Home, Package, UtensilsCrossed,
  Car, Wrench, Baby, Wallet, Calendar, MapPin, Phone, Headset, Receipt,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import Link from 'next/link';

type MissionType = 'ride' | 'parcel' | 'food' | 'nanny' | 'handyman';

const TYPE_CONFIG: Record<MissionType, {
  label: string;
  shortLabel: string;
  collection: string;
  icon: React.ElementType;
  rebookHref: string;
  color: string;
  itemNoun: string;
}> = {
  ride:     { label: 'Ride',           shortLabel: 'Ride',     collection: 'rides',          icon: Car,             rebookHref: '/ride/book',  color: 'from-blue-500/15 to-blue-500/5',     itemNoun: 'ride request' },
  parcel:   { label: 'Parcel',         shortLabel: 'Parcel',   collection: 'parcels',        icon: Package,         rebookHref: '/parcel',     color: 'from-purple-500/15 to-purple-500/5', itemNoun: 'parcel manifest' },
  food:     { label: 'Food Order',     shortLabel: 'Food',     collection: 'food_orders',    icon: UtensilsCrossed, rebookHref: '/food',       color: 'from-orange-500/15 to-orange-500/5', itemNoun: 'food order' },
  nanny:    { label: 'Nanny Booking',  shortLabel: 'Nanny',    collection: 'nanny_jobs',     icon: Baby,            rebookHref: '/nanny',      color: 'from-pink-500/15 to-pink-500/5',     itemNoun: 'nanny booking' },
  handyman: { label: 'Handyman Job',   shortLabel: 'Handyman', collection: 'handyman_jobs',  icon: Wrench,          rebookHref: '/handyman',   color: 'from-amber-500/15 to-amber-500/5',   itemNoun: 'handyman job' },
};

function formatTimestamp(t: any): string {
  if (!t) return '—';
  try {
    const d = t.toDate ? t.toDate() : t.seconds ? new Date(t.seconds * 1000) : new Date(t);
    return format(d, "MMM d, yyyy 'at' h:mm a");
  } catch {
    return '—';
  }
}

function formatXAF(value: any): string {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${n.toLocaleString()} XAF`;
}

export default function CanceledMissionPage() {
  const router = useRouter();
  const params = useParams();
  const firestore = useFirestore();
  const rawType = String(params?.type || '').toLowerCase() as MissionType;
  const id = String(params?.id || '');

  const config = TYPE_CONFIG[rawType];
  const [mission, setMission] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!firestore || !config || !id) {
        setLoading(false);
        return;
      }
      try {
        const snap = await getDoc(doc(firestore, config.collection, id));
        if (cancelled) return;
        if (!snap.exists()) {
          setNotFound(true);
        } else {
          setMission({ id: snap.id, ...snap.data() });
        }
      } catch {
        setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [firestore, config, id]);

  const total = useMemo(() => {
    if (!mission) return null;
    return mission.totalFare ?? mission.fare ?? mission.totalAmount ?? mission.total ?? mission.price ?? mission.amount ?? null;
  }, [mission]);

  const refundIssued = useMemo(() => {
    if (!mission) return false;
    return Boolean(mission.refundedAt || mission.refundAmount || mission.paymentStatus === 'refunded' || mission.walletRefunded);
  }, [mission]);

  if (!config) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
        <XCircle className="size-12 text-muted-foreground mb-4" />
        <h1 className="text-xl font-black uppercase tracking-tighter">Unknown Service</h1>
        <p className="text-xs font-medium text-muted-foreground mt-2 max-w-sm">We couldn't recognise this booking type.</p>
        <Button asChild className="mt-6"><Link href="/user/dashboard">Back to dashboard</Link></Button>
      </div>
    );
  }

  const TypeIcon = config.icon;

  return (
    <div className={cn("min-h-screen bg-background flex flex-col")}>
      {/* Header */}
      <header className="px-4 py-3 border-b border-border/40 flex items-center justify-between sticky top-0 bg-background/85 backdrop-blur z-20">
        <Button variant="ghost" size="icon" onClick={() => router.push('/user/dashboard')} className="size-9">
          <ArrowLeft className="size-4" />
        </Button>
        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Cancellation Receipt</div>
        <div className="size-9" />
      </header>

      <main className="flex-1 flex flex-col items-center px-4 py-8 max-w-md mx-auto w-full">
        {/* Hero */}
        <div className={cn("w-full rounded-3xl border border-border/40 bg-gradient-to-br p-6 sm:p-8 text-center relative overflow-hidden", config.color)}>
          <div className="absolute inset-0 opacity-[0.03] bg-[radial-gradient(circle_at_30%_20%,#000_0%,transparent_50%)]" />
          <div className="relative">
            <div className="size-20 mx-auto rounded-full bg-destructive/10 border border-destructive/20 flex items-center justify-center mb-5 ring-8 ring-destructive/5">
              <XCircle className="size-10 text-destructive" strokeWidth={2.2} />
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-destructive/10 text-destructive text-[9px] font-black uppercase tracking-[0.25em] mb-3">
              <span className="size-1.5 rounded-full bg-destructive animate-pulse" />
              Canceled
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tighter mb-2">
              Your {config.shortLabel.toLowerCase()} was canceled
            </h1>
            <p className="text-xs font-medium text-muted-foreground max-w-sm mx-auto leading-relaxed">
              You canceled this {config.itemNoun}. {refundIssued ? 'Any prepaid amount has been refunded to your wallet.' : 'No charges have been applied to your account.'}
            </p>
          </div>
        </div>

        {/* Details Card */}
        <Card className="w-full mt-5 border-none shadow-sm bg-card">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-border/30">
              <div className="flex items-center gap-3 min-w-0">
                <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                  <TypeIcon className="size-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">{config.label}</p>
                  <p className="text-sm font-black truncate">{(mission as any)?.publicId || `#${id.slice(0, 10).toUpperCase()}`}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground">Status</p>
                <p className="text-sm font-black text-destructive">Canceled</p>
              </div>
            </div>

            {loading ? (
              <div className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            ) : notFound ? (
              <p className="text-xs font-medium text-muted-foreground py-2">Booking record not available.</p>
            ) : mission ? (
              <div className="space-y-3 text-xs">
                {/* Pickup */}
                {(mission.pickupAddress || mission.pickup) && (
                  <Row icon={MapPin} label="Pickup" value={mission.pickupAddress || mission.pickup?.address || mission.pickup} />
                )}
                {/* Dropoff / restaurant */}
                {(mission.dropoffAddress || mission.dropoff) && (
                  <Row icon={MapPin} label="Drop-off" value={mission.dropoffAddress || mission.dropoff?.address || mission.dropoff} />
                )}
                {mission.restaurantName && (
                  <Row icon={UtensilsCrossed} label="Restaurant" value={mission.restaurantName} />
                )}
                {mission.deliveryAddress && (
                  <Row icon={MapPin} label="Delivery to" value={mission.deliveryAddress} />
                )}
                {/* Scheduled */}
                {mission.scheduledAt && (
                  <Row icon={Calendar} label="Scheduled" value={formatTimestamp(mission.scheduledAt)} />
                )}
                {/* Created */}
                {mission.createdAt && (
                  <Row icon={Calendar} label="Booked" value={formatTimestamp(mission.createdAt)} />
                )}
                {/* Cancelled at */}
                {mission.cancelledAt && (
                  <Row icon={XCircle} label="Canceled at" value={formatTimestamp(mission.cancelledAt)} />
                )}
                {/* Reason */}
                {mission.cancellationReason && (
                  <Row icon={Receipt} label="Reason" value={mission.cancellationReason} />
                )}
                {/* Total */}
                {total !== null && (
                  <Row icon={Wallet} label={refundIssued ? 'Refunded' : 'Amount'} value={formatXAF(total)} highlight={refundIssued ? 'success' : undefined} />
                )}
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* Refund Notice */}
        {refundIssued && (
          <div className="w-full mt-3 rounded-2xl border border-green-500/20 bg-green-500/5 p-4 flex items-start gap-3">
            <div className="size-8 rounded-full bg-green-500/15 flex items-center justify-center text-green-600 shrink-0">
              <Wallet className="size-4" />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-green-600">Refund processed</p>
              <p className="text-[11px] font-medium text-muted-foreground mt-0.5">Funds returned to your wallet. Available for your next booking.</p>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="w-full mt-6 space-y-2.5">
          <Button asChild className="w-full h-12 font-black uppercase tracking-wider text-xs">
            <Link href={config.rebookHref}>
              <RefreshCw className="size-4 mr-2" /> Book Another {config.shortLabel}
            </Link>
          </Button>
          <Button asChild variant="outline" className="w-full h-12 font-black uppercase tracking-wider text-xs">
            <Link href="/user/dashboard">
              <Home className="size-4 mr-2" /> Back to Dashboard
            </Link>
          </Button>
          <Button asChild variant="ghost" className="w-full h-10 font-bold uppercase tracking-wider text-[10px] text-muted-foreground hover:text-foreground">
            <a href="https://wa.me/237676998732" target="_blank" rel="noopener noreferrer">
              <Headset className="size-3.5 mr-2" /> Need help? Contact support
            </a>
          </Button>
        </div>

        <p className="text-[9px] font-medium text-muted-foreground mt-8 text-center max-w-xs leading-relaxed uppercase tracking-wider">
          Reference ID: {(mission as any)?.publicId || id.slice(0, 16).toUpperCase()}
        </p>
      </main>
    </div>
  );
}

function Row({ icon: Icon, label, value, highlight }: { icon: React.ElementType; label: string; value: any; highlight?: 'success' | 'destructive' }) {
  if (!value) return null;
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <div className="flex items-center gap-2 text-muted-foreground shrink-0">
        <Icon className="size-3.5" />
        <span className="text-[10px] font-black uppercase tracking-wider">{label}</span>
      </div>
      <span className={cn(
        "text-[11px] font-bold text-right truncate max-w-[60%]",
        highlight === 'success' && 'text-green-600',
        highlight === 'destructive' && 'text-destructive',
      )}>
        {String(value)}
      </span>
    </div>
  );
}
