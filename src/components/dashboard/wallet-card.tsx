
'use client';

import { Button } from "../ui/button";
import { Plus, Scan, Star } from "lucide-react";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import Image from "next/image";
import Link from "next/link";

type WalletCardProps = {
    walletBalance?: number;
    points?: number;
}

export function WalletCard({ walletBalance, points }: WalletCardProps) {
    const cardBg = PlaceHolderImages.find(img => img.id === 'card-background');

    return (
        <section className="relative w-full overflow-hidden rounded-2xl shadow-xl shadow-primary/10 group">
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
                        <h3 className="text-white text-3xl font-bold tracking-tight">₣{walletBalance?.toFixed(2) ?? '0.00'}</h3>
                    </div>
                    <div className="bg-white/10 backdrop-blur-sm px-3 py-1 rounded-lg border border-white/10 flex items-center gap-2">
                        <Star className="h-4 w-4 text-yellow-400" />
                        <span className="text-white text-sm font-semibold">{points || 0} pts</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Button asChild className="flex-1 h-11 rounded-xl active:scale-[0.98]">
                        <Link href="/profile/wallet">
                            <Plus className="h-5 w-5" />
                            Top Up
                        </Link>
                    </Button>
                    <Button variant="secondary" className="flex-1 h-11 rounded-xl bg-white/10 hover:bg-white/20 text-white backdrop-blur-sm border border-white/10 active:scale-[0.98]">
                        <Scan className="h-5 w-5" />
                        Scan
                    </Button>
                </div>
            </div>
        </section>
    );
}
