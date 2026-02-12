'use client';

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import Link from "next/link";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Search, ArrowRight, MessageSquare, FileQuestion, Sparkles } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { findParcelByTrackingId } from "@/ai/flows/track-parcel-flow";
import { useUser } from "@/firebase";

export default function HeroSection() {
  const heroImage = PlaceHolderImages.find((img) => img.id === "hero-background");
  const [trackingId, setTrackingId] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const { user, isUserLoading } = useUser();

  const whatsappNumber = "237676998732";
  const whatsappUrl = `https://wa.me/${whatsappNumber}`;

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
          title: 'Not Found',
          description: `No parcel found with tracking ID: ${trackingId}`,
        });
      }
    } catch (error) {
        console.error("Error tracking parcel:", error);
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Could not perform search. Please try again later.',
        });
    } finally {
        setIsSearching(false);
    }
  };

  return (
    <section id="home" className="relative w-full min-h-screen flex items-center justify-center overflow-hidden">
      {heroImage && (
        <Image
          src={heroImage.imageUrl}
          alt={heroImage.description}
          fill
          className="object-cover"
          priority
          data-ai-hint={heroImage.imageHint}
        />
      )}
      <div className="absolute inset-0 bg-black/60" />
      <div className="relative z-10 flex flex-col items-center justify-center h-full text-center px-4 py-16">
        
        <div className="flex items-center gap-3 mb-6 animate-in fade-in zoom-in duration-700">
            <Badge className="text-[10px] py-1 px-4 bg-primary/20 text-primary border border-primary/30 uppercase font-black tracking-widest">
                EataLyft Technologies Ltd
            </Badge>
            <Link href="/faq">
                <Badge variant="outline" className="text-[10px] py-1 px-4 border-white/20 text-white/80 hover:bg-white/10 transition-colors uppercase font-black tracking-widest flex items-center gap-1">
                    <FileQuestion size={12} /> Support Hub
                </Badge>
            </Link>
        </div>
        
        <h1 className="text-5xl md:text-6xl lg:text-7xl xl:text-8xl font-black tracking-tighter font-headline text-white animate-fade-in-down uppercase leading-[0.9]">
          One App, <br/> <span className="text-primary">Infinite Moves.</span>
        </h1>
        
        <div className="max-w-2xl mx-auto mt-8 space-y-4">
            <p className="text-lg md:text-2xl text-neutral-200 font-black uppercase tracking-tight">
                Cameroon's Integrated Smart Mobility Ecosystem.
            </p>
            <p className="text-base md:text-lg text-neutral-400 font-medium leading-relaxed px-4">
                EataLyft Technologies Ltd provides high-fidelity ride-hailing, gourmet food delivery, 
                precision logistics, and inter-city travel booking—all unified in a single, secure platform.
            </p>
        </div>
        
        <form onSubmit={handleTrackParcel} className="mt-10 w-full max-w-md animate-in fade-in slide-in-from-bottom-4 duration-700 delay-200">
          <div className="group relative">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" />
            <Input
              className="h-16 w-full rounded-2xl border-2 border-transparent bg-background/50 pl-12 pr-32 font-mono text-sm uppercase tracking-widest shadow-2xl backdrop-blur-md transition-colors focus:border-primary/50 focus:bg-background/70"
              placeholder="Track Logistics ID..."
              value={trackingId}
              onChange={(e) => setTrackingId(e.target.value)}
              disabled={isSearching}
            />
            <div className="absolute inset-y-0 right-2 flex items-center">
              <Button
                type="submit"
                className="h-12 rounded-xl px-6 font-black uppercase tracking-widest text-xs"
                disabled={isSearching || !trackingId.trim()}
              >
                {isSearching ? "..." : "Track"}
              </Button>
            </div>
          </div>
        </form>

        <div className="mt-12 flex flex-col items-center gap-6 animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-300">
          {!isUserLoading && (
            <>
              {user ? (
                <div className="flex flex-col items-center gap-4">
                  <p className="text-white/80 text-[10px] font-black uppercase tracking-[0.3em]">Protocol Verified: {user.displayName?.split(' ')[0]}</p>
                  <Button asChild size="lg" className="rounded-2xl px-10 h-16 text-sm font-black uppercase tracking-widest shadow-2xl shadow-primary/40 group active:scale-[0.98] transition-all">
                    <Link href="/dashboard">
                      Access Dashboard
                      <ArrowRight className="ml-2 h-5 w-5 group-hover:translate-x-1 transition-transform" />
                    </Link>
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-6">
                  <div className="flex flex-wrap justify-center gap-4">
                    <Button asChild size="lg" className="rounded-2xl px-10 h-16 text-sm font-black uppercase tracking-widest shadow-xl shadow-primary/30 active:scale-[0.98] transition-all">
                      <Link href="/signup">Join the Fleet</Link>
                    </Button>
                    <Button asChild variant="outline" size="lg" className="rounded-2xl px-10 h-16 text-sm font-black uppercase tracking-widest border-white/20 bg-white/5 text-white hover:bg-white/10 active:scale-[0.98] transition-all backdrop-blur-md">
                      <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
                        <MessageSquare className="h-5 w-5 text-primary" />
                        Live Support
                      </a>
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

      </div>
    </section>
  );
}
