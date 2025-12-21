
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
import { useFirestore } from "@/firebase";
import { collection, query, where, getDocs, limit } from "firebase/firestore";
import { useToast } from "@/hooks/use-toast";


export default function HeroSection() {
  const heroImage = PlaceHolderImages.find((img) => img.id === "hero-background");
  const [trackingId, setTrackingId] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();

  const handleTrackParcel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingId.trim() || !firestore) return;

    setIsSearching(true);
    try {
      const parcelsRef = collection(firestore, 'parcels');
      const q = query(parcelsRef, where('trackingId', '==', trackingId.toUpperCase()), limit(1));
      const querySnapshot = await getDocs(q);

      if (!querySnapshot.empty) {
        const parcelDoc = querySnapshot.docs[0];
        router.push(`/track/${parcelDoc.id}`);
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
        
        <form onSubmit={handleTrackParcel} className="mt-8 w-full max-w-lg">
          <div className="group relative">
              <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary" />
              <Input
                  className="h-14 w-full rounded-full border-2 border-white/20 bg-black/30 pl-12 pr-32 shadow-lg text-white font-mono uppercase placeholder:normal-case placeholder:font-sans"
                  placeholder="Track your parcel..."
                  value={trackingId}
                  onChange={(e) => setTrackingId(e.target.value)}
              />
              <div className="absolute inset-y-0 right-2 flex items-center">
                  <Button type="submit" disabled={isSearching} className="rounded-full h-11 w-24 text-base font-bold">
                     {isSearching ? '...' : 'Track'}
                  </Button>
              </div>
          </div>
        </form>

        <div className="mt-8 flex flex-col sm:flex-row gap-4">
          <Button asChild size="lg" className="text-lg">
            <Link href="#download">Download App</Link>
          </Button>
          <Button asChild variant="secondary" size="lg" className="text-lg">
            <Link href="#services">Explore Services</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
