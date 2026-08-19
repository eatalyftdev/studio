
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Scan, Star } from "lucide-react";
import Image from "next/image";
import { PlaceHolderImages } from "@/lib/placeholder-images";

export default function WalletSection() {
    const cardBg = PlaceHolderImages.find(img => img.id === 'card-background');

  return (
    <section id="wallet" className="py-16 lg:py-24 bg-secondary">
      <div className="container mx-auto px-4 md:px-6">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          <div className="text-center md:text-left">
            <h2 className="text-4xl font-bold font-headline text-foreground">
              EataPay Wallet
            </h2>
            <p className="text-2xl text-muted-foreground mt-2 font-body">
              One wallet, seamless payments throughout the system.
            </p>
            <p className="mt-4 text-lg text-muted-foreground">
              Use one EataPay wallet for bus tickets, hotel stays, home services, Agent fulfillment, and supported local payment gateways. Secure, clear, and designed for everyday life.
            </p>
             <Button asChild size="lg" className="mt-8">
                <Link href="/payments">Learn about EataPay</Link>
            </Button>
          </div>
          <div className="relative w-full max-w-md mx-auto">
             <section className="relative w-full overflow-hidden rounded-2xl shadow-xl shadow-primary/20 group transform transition-transform duration-500 hover:scale-105 hover:rotate-3">
                <div className="absolute inset-0 bg-gradient-to-br from-secondary to-black z-0"></div>
                {cardBg &&
                    <Image 
                        src={cardBg.imageUrl} 
                        alt={cardBg.description}
                        fill
                        className="object-cover opacity-20 mix-blend-overlay"
                        data-ai-hint={cardBg.imageHint}
                    />
                }
                <div className="relative z-10 p-5 flex flex-col gap-6">
                    <div className="flex justify-between items-start">
                        <div className="flex flex-col">
                            <span className="text-muted-foreground text-xs font-medium uppercase tracking-widest mb-1">Total Balance</span>
                            <h3 className="text-white text-4xl font-bold tracking-tight">₣45,200.00</h3>
                        </div>
                        <div className="bg-white/10 backdrop-blur-sm px-3 py-1 rounded-lg border border-white/10 flex items-center gap-2">
                            <Star className="h-4 w-4 text-yellow-400 fill-yellow-400" />
                            <span className="text-white text-sm font-semibold">2,400 pts</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <Button className="flex-1 h-12 rounded-xl active:scale-[0.98]">
                            <Plus className="h-5 w-5 mr-2" />
                            Top Up
                        </Button>
                        <Button variant="secondary" className="flex-1 h-12 rounded-xl bg-white/10 hover:bg-white/20 text-white backdrop-blur-sm border border-white/10 active:scale-[0.98]">
                            <Scan className="h-5 w-5 mr-2" />
                            Scan
                        </Button>
                    </div>
                </div>
            </section>
          </div>
        </div>
      </div>
    </section>
  );
}

    
