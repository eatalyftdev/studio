'use client';

/**
 * @fileOverview Universal Mission Tracking Interface.
 * Flexible terminal synchronized with all ecosystem mission types (Parcel, Ride, Travel, Hotel).
 * Identifies mission signatures and routes to appropriate high-fidelity tracking hubs.
 */

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Package, ShieldCheck, Zap, ArrowRight, Activity, Car, Plane, Bus, BedDouble } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { findParcelByTrackingId } from "@/ai/flows/track-parcel-flow";
import SiteNav from "@/components/marketing/site-nav";
import SiteFooter from "@/components/marketing/site-footer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useFirestore } from "@/firebase";
import { doc, getDoc } from "firebase/firestore";

export default function TrackOrderPage() {
  const [trackingId, setTrackingId] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const firestore = useFirestore();

  const handleTrackMission = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = trackingId.trim().toUpperCase();
    if (!id) return;

    setIsSearching(true);
    try {
      // 1. Identify Vertical Signature: Logistics Protocol
      if (id.startsWith('EAT-')) {
          const result = await findParcelByTrackingId({ trackingId: id });
          if (result.parcelId) {
            router.push(`/track/${result.parcelId}`);
            return;
          }
      }

      // 2. Direct Hub Verification (Multi-Vertical Search)
      if (firestore) {
          // A. Check for Aviation Manifests
          const flightSnap = await getDoc(doc(firestore, 'flights', id));
          if (flightSnap.exists()) {
              router.push(`/history/flight/${id}`);
              return;
          }

          // B. Check for Stay Manifests (Hotel Bookings)
          const hotelSnap = await getDoc(doc(firestore, 'hotel_bookings', id));
          if (hotelSnap.exists()) {
              router.push(`/history/hotel/${id}`);
              return;
          }

          // C. Check for Mobility Manifests
          const rideSnap = await getDoc(doc(firestore, 'rides', id));
          if (rideSnap.exists()) {
              router.push(`/ride/${id}`);
              return;
          }

          // D. Check for Inter-City Travel Vouchers
          const busSnap = await getDoc(doc(firestore, 'bus', id));
          if (busSnap.exists()) {
              router.push(`/history/bus/${id}`);
              return;
          }
      }

      toast({
        variant: 'destructive',
        title: 'Node Not Found',
        description: `Mission manifest ${id} not found in current grid cycle.`,
      });
    } catch (error) {
        console.error("[Tracking Authority] Audit failure:", error);
        toast({ variant: 'destructive', title: 'Authority Hub Offline' });
    } finally {
        setIsSearching(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background font-display transition-colors duration-700">
      <SiteNav />
      <main className="flex-1 flex flex-col items-center justify-center p-6 pt-32 pb-24 relative overflow-y-auto">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[120px] -z-10"></div>
        
        <div className="w-full max-w-xl animate-in fade-in zoom-in-95 duration-700">
            <Card className="border-none shadow-2xl bg-card rounded-[3rem] overflow-hidden relative group">
                <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                
                <CardHeader className="p-10 pb-6 text-center space-y-4">
                    <div className="flex items-center justify-center gap-4 mx-auto mb-2 opacity-40">
                        <Car size={24}/> <Package size={24}/> <Plane size={24}/> <Bus size={24}/> <BedDouble size={24} />
                    </div>
                    <div className="space-y-2">
                        <CardTitle className="text-4xl font-black uppercase tracking-tighter text-foreground">Track <br/> <span className="text-primary">Mission Node</span></CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase tracking-[0.3em] opacity-60">
                            Synchronize with any active ecosystem manifest
                        </CardDescription>
                    </div>
                </CardHeader>

                <CardContent className="p-10 pt-0">
                    <form onSubmit={handleTrackMission} className="space-y-8">
                        <div className="relative group">
                            <Search className="absolute left-5 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <Input
                                className="h-16 w-full rounded-2xl border-none bg-secondary/50 pl-14 pr-10 font-mono text-lg font-black uppercase tracking-[0.3em] shadow-inner focus-visible:ring-1 focus-visible:ring-primary/20 transition-all"
                                placeholder="ENTER MANIFEST ID"
                                value={trackingId}
                                onChange={(e) => setTrackingId(e.target.value.toUpperCase())}
                                disabled={isSearching}
                            />
                        </div>

                        <Button
                            type="submit"
                            className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl text-xs uppercase tracking-[0.3em] shadow-xl shadow-primary/30 flex items-center justify-between px-8 transition-all group"
                            disabled={isSearching || !trackingId.trim()}
                        >
                            <span>{isSearching ? "SYNCING HUB..." : "ACTIVATE RADAR"}</span>
                            <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                        </Button>
                    </form>

                    <div className="mt-12 p-6 rounded-[2rem] bg-secondary/30 border border-border/50 flex items-start gap-4">
                        <ShieldCheck className="size-6 text-primary shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <p className="text-[10px] font-black uppercase tracking-widest">Protocol Support</p>
                            <p className="text-[9px] font-medium text-muted-foreground leading-relaxed uppercase opacity-60">
                                This terminal supports stay manifests, inter-city vouchers, logistics tracking codes, and mobility identifiers.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>
            
            <div className="mt-10 flex justify-center items-center gap-6 opacity-40 grayscale">
                <ShieldCheck size={16} />
                <p className="text-[9px] font-black uppercase tracking-[0.4em]">Grid Master Node Active</p>
                <Activity size={16} />
            </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
