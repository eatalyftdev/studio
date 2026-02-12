
'use client';

import { Button } from "../ui/button";
import { Plus, Scan, Star, Wallet, ArrowUpRight } from "lucide-react";
import { PlaceHolderImages } from "@/lib/placeholder-images";
import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

type WalletCardProps = {
    walletBalance?: number;
    points?: number;
}

export function WalletCard({ walletBalance, points }: WalletCardProps) {
    const cardBg = PlaceHolderImages.find(img => img.id === 'card-background');

    return (
        <section className="relative w-full overflow-hidden rounded-[2.5rem] shadow-2xl shadow-primary/10 group animate-in zoom-in-95 duration-700">
            {/* High-End Gradient Background */}
            <div className="absolute inset-0 bg-gradient-to-br from-[#1c2434] via-[#221010] to-black z-0"></div>
            
            {cardBg && (
                <Image 
                    src={cardBg.imageUrl} 
                    alt={cardBg.description}
                    fill
                    className="object-cover opacity-10 mix-blend-overlay group-hover:scale-110 transition-transform duration-700"
                    data-ai-hint={cardBg.imageHint}
                />
            )}

            {/* Decorative Pulse */}
            <div className="absolute -right-10 -top-10 size-40 bg-primary/5 rounded-full blur-3xl"></div>

            <div className="relative z-10 p-8 flex flex-col gap-10">
                <div className="flex justify-between items-start">
                    <div className="flex flex-col gap-2">
                        <span className="text-white/40 text-[10px] font-black uppercase tracking-[0.3em]">Total Settlement Pool</span>
                        <div className="flex items-baseline gap-2">
                            <span className="text-primary text-xl font-black">₣</span>
                            <h3 className="text-white text-4xl md:text-5xl font-black tracking-tighter">
                                {walletBalance?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00'}
                            </h3>
                        </div>
                    </div>
                    <Link href="/profile/wallet" className="bg-white/5 backdrop-blur-xl px-5 py-3 rounded-2xl border border-white/10 flex items-center gap-4 hover:bg-white/10 transition-all active:scale-95 group/points">
                        <div className="size-10 rounded-xl bg-amber-500/20 flex items-center justify-center transition-transform group-hover/points:rotate-12">
                            <Star className="size-5 text-amber-500 fill-current" />
                        </div>
                        <div className="flex flex-col items-start">
                            <span className="text-white text-lg font-black tracking-tight leading-none">{points || 0}</span>
                            <span className="text-white/40 text-[9px] font-bold uppercase tracking-widest">Star Points</span>
                        </div>
                    </Link>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-4">
                    <Button asChild className="w-full sm:flex-1 h-16 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-[0.2em] text-[11px] shadow-xl shadow-primary/30 group/btn">
                        <Link href="/profile/wallet">
                            <Plus className="size-5 group-hover/btn:rotate-90 transition-transform duration-500" />
                            Secure Top-Up
                        </Link>
                    </Button>
                    <Button variant="outline" className="w-full sm:flex-1 h-16 rounded-2xl bg-white/5 hover:bg-white/10 text-white border-white/10 backdrop-blur-md font-black uppercase tracking-[0.2em] text-[11px] group/btn">
                        <Link href="/scan" className="flex items-center gap-3">
                            <Scan className="size-5 group-hover/btn:scale-110 transition-transform" />
                            Instant ID Scan
                        </Link>
                    </Button>
                </div>
            </div>
            
            {/* Bottom Insight Bar */}
            <div className="relative z-10 bg-white/5 backdrop-blur-sm border-t border-white/5 py-4 px-8 flex justify-between items-center group-hover:bg-white/10 transition-colors">
                <div className="flex items-center gap-3">
                    <Wallet className="size-4 text-primary" />
                    <span className="text-[10px] font-black text-white/60 uppercase tracking-[0.3em]">EataPay Ledger Protocol</span>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-black text-green-500 uppercase tracking-widest">
                    <ArrowUpRight size={14} /> Encrypted Node
                </div>
            </div>
        </section>
    );
}
