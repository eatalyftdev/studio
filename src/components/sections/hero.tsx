import Image from "next/image";
import { Button } from "@/components/ui/button";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import Link from "next/link";
import { Badge } from "../ui/badge";

export default function HeroSection() {
  const heroImage = PlaceHolderImages.find((img) => img.id === "hero-background");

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
