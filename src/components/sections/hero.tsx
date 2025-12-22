
'use client';

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import Link from "next/link";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Search } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { findParcelByTrackingId } from "@/ai/flows/track-parcel-flow";


export default function HeroSection() {
  const heroImage = PlaceHolderImages.find((img) => img.id === "hero-background");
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
    <section id="home" className="relative w-full min-h-screen flex items-center justify-center">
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
        
        <Link href="#" className="mb-4">
           <Badge className="text-sm py-1 px-4 bg-primary/20 text-primary border-primary/30 hover:bg-primary/30 transition-colors">
            Eatalyft Ecosystem 2.0 is live
           </Badge>
        </Link>
        
        <h1 className="text-5xl md:text-6xl lg:text-7xl xl:text-8xl font-extrabold tracking-tighter font-headline text-white animate-fade-in-down">
          One App, Infinite Moves
        </h1>
        <p className="max-w-[700px] mx-auto mt-4 text-lg md:text-xl text-neutral-200 font-body">
          Your world of convenience in a single tap. Rides, food, deliveries, and more—all unified.
        </p>
        
        <form onSubmit={handleTrackParcel} className="mt-8 w-full max-w-md">
          <div className="group relative">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" />
            <Input
              className="h-14 w-full rounded-full border-2 border-transparent bg-background/50 pl-12 pr-32 font-mono text-sm uppercase tracking-widest shadow-lg backdrop-blur-md transition-colors focus:border-primary/50 focus:bg-background/70"
              placeholder="Track Your Parcel..."
              value={trackingId}
              onChange={(e) => setTrackingId(e.target.value)}
              disabled={isSearching}
            />
            <div className="absolute inset-y-0 right-2 flex items-center">
              <Button
                type="submit"
                className="rounded-full shadow-md"
                disabled={isSearching || !trackingId.trim()}
              >
                {isSearching ? "Searching..." : "Track"}
              </Button>
            </div>
          </div>
        </form>

      </div>
    </section>
  );
}
