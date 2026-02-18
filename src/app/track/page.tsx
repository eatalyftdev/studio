'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Package, ShieldCheck, Zap, ArrowRight, ArrowLeft, Activity } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { findParcelByTrackingId } from "@/ai/flows/track-parcel-flow";
import Header from "@/components/header";
import Footer from "@/components/footer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export default function TrackOrderPage() {
  const [trackingId, setTrackingId] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  const handleTrackParcel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingId.trim()) return;

    setIsSearching(true);
    try {
      const result = await findParcelByTrackingId({ trackingId });

      if (result.parcelId) {
        router.push(`/track/${result.parcelId}`);
      } else {
        toast({
          variant: 'destructive',
          title: 'Mission Node Missing',
          description: `No active mission found for ID: ${trackingId}`,
        });
      }
    } catch (error) {
        toast({
            variant: 'destructive',
            title: 'Protocol Error',
            description: 'Could not sync with the tracking node.',
        });
    } finally {
        setIsSearching(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background font-display transition-colors duration-700">
      <Header />
      <main className="flex-1 flex flex-col items-center justify-center p-6 pt-32 pb-24 relative overflow-y-auto">
        {/* Dynamic Background Decor */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[120px] -z-10"></div>
        
        <div className="w-full max-w-xl animate-in fade-in zoom-in-95 duration-700">
            <Card className="border-none shadow-2xl bg-card rounded-[3rem] overflow-hidden relative group">
                <div className="absolute top-0 left-0 w-full h-1.5 bg-primary"></div>
                
                <CardHeader className="p-10 pb-6 text-center space-y-4">
                    <div className="size-20 rounded-[2rem] bg-primary/10 flex items-center justify-center text-primary mx-auto shadow-inner border border-primary/20">
                        <Package size={40} strokeWidth={1.5} />
                    </div>
                    <div className="space-y-2">
                        <CardTitle className="text-4xl font-black uppercase tracking-tighter text-foreground">Mission <br/> <span className="text-primary">Intelligence</span></CardTitle>
                        <CardDescription className="text-xs font-bold uppercase tracking-[0.3em] opacity-60">
                            Synchronize with your delivery node
                        </CardDescription>
                    </div>
                </CardHeader>

                <CardContent className="p-10 pt-0">
                    <form onSubmit={handleTrackParcel} className="space-y-8">
                        <div className="relative group">
                            <Search className="absolute left-5 top-1/2 -translate-y-1/2 size-5 text-muted-foreground group-focus-within:text-primary transition-colors" />
                            <Input
                                className="h-16 w-full rounded-2xl border-none bg-secondary/50 pl-14 pr-10 font-mono text-lg font-black uppercase tracking-[0.3em] shadow-inner focus-visible:ring-1 focus-visible:ring-primary/20 transition-all placeholder:text-muted-foreground/30"
                                placeholder="EAT-XXXXXX"
                                value={trackingId}
                                onChange={(e) => setTrackingId(e.target.value.toUpperCase())}
                                disabled={isSearching}
                            />
                        </div>

                        <Button
                            type="submit"
                            className="w-full h-16 bg-primary hover:bg-red-600 text-white font-black rounded-2xl text-sm uppercase tracking-[0.3em] shadow-xl shadow-primary/30 flex items-center justify-between px-8 active:scale-[0.98] transition-all group overflow-hidden"
                            disabled={isSearching || !trackingId.trim()}
                        >
                            <span className="relative z-10">{isSearching ? "SYNCING..." : "ACTIVATE TRACKING"}</span>
                            <div className="p-2 rounded-xl bg-white/20 group-hover:translate-x-1 transition-transform border border-white/10 relative z-10">
                                <ArrowRight size={20} />
                            </div>
                        </Button>
                    </form>

                    <div className="mt-12 grid grid-cols-2 gap-4">
                        <div className="p-4 rounded-2xl bg-secondary/30 border border-border/50 flex flex-col gap-2">
                            <ShieldCheck className="size-5 text-primary" />
                            <p className="text-[10px] font-black uppercase tracking-widest text-foreground">Secure Log</p>
                            <p className="text-[8px] font-medium text-muted-foreground leading-relaxed uppercase">End-to-end encrypted tracking corridors.</p>
                        </div>
                        <div className="p-4 rounded-2xl bg-secondary/30 border border-border/50 flex flex-col gap-2">
                            <Zap className="size-5 text-primary" />
                            <p className="text-[10px] font-black uppercase tracking-widest text-foreground">Live Sync</p>
                            <p className="text-[8px] font-medium text-muted-foreground leading-relaxed uppercase">Real-time geospatial manifest synchronization.</p>
                        </div>
                    </div>
                </CardContent>
            </Card>
            
            <div className="mt-10 flex justify-center items-center gap-6 opacity-40 grayscale">
                <ShieldCheck size={16} />
                <p className="text-[9px] font-black uppercase tracking-[0.4em]">Node Cluster Sync active</p>
                <Activity size={16} />
            </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
