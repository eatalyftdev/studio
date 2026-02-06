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
        <section className="relative w-full overflow-hidden rounded-[2rem] shadow-2xl shadow-primary/10 group animate-in zoom-in-95 duration-1000">
            {/* High-End Gradient Background */}
            <div className="absolute inset-0 bg-gradient-to-br from-[#1c2434] via-[#221010] to-black z-0"></div>
            
            {cardBg && (
                <Image 
                    src={cardBg.imageUrl} 
                    alt={cardBg.description}
                    fill
                    className="object-cover opacity-10 mix-blend-overlay group-hover:scale-110 transition-transform duration-[length:2000ms]"
                    data-ai-hint={cardBg.imageHint}
                />
            )}

            {/* Decorative Pulse */}
            <div className="absolute -right-10 -top-10 size-40 bg-primary/5 rounded-full blur-3xl"></div>

            <div className="relative z-10 p-7 flex flex-col gap-8">
                <div className="flex justify-between items-start">
                    <div className="flex flex-col gap-1">
                        <span className="text-white/40 text-[10px] font-black uppercase tracking-[0.3em]">Settlement Pool</span>
                        <div className="flex items-baseline gap-2">
                            <span className="text-primary text-xl font-black">₣</span>
                            <h3 className="text-white text-4xl font-black tracking-tighter">
                                {walletBalance?.toLocaleString(undefined, { minimumFractionDigits: 2 }) ?? '0.00'}
                            </h3>
                        </div>
                    </div>
                    <Link href="/profile/wallet" className="bg-white/5 backdrop-blur-xl px-4 py-2 rounded-2xl border border-white/10 flex items-center gap-3 hover:bg-white/10 transition-all active:scale-95">
                        <div className="size-8 rounded-xl bg-amber-500/20 flex items-center justify-center">
                            <Star className="size-4 text-amber-500 fill-current" />
                        </div>
                        <div className="flex flex-col items-start">
                            <span className="text-white text-sm font-black tracking-tight leading-none">{points || 0}</span>
                            <span className="text-white/40 text-[8px] font-bold uppercase tracking-widest">Stars</span>
                        </div>
                    </Link>
                </div>

                <div className="flex items-center gap-4">
                    <Button asChild className="flex-1 h-14 rounded-2xl bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-xs shadow-xl shadow-primary/30 group/btn">
                        <Link href="/profile/wallet">
                            <Plus className="size-4 group-hover/btn:rotate-90 transition-transform duration-500" />
                            Secure Top-Up
                        </Link>
                    </Button>
                    <Button variant="outline" className="flex-1 h-14 rounded-2xl bg-white/5 hover:bg-white/10 text-white border-white/10 backdrop-blur-md font-black uppercase tracking-widest text-xs group/btn">
                        <Link href="/scan" className="flex items-center gap-2">
                            <Scan className="size-4 group-hover/btn:scale-110 transition-transform" />
                            Instant Scan
                        </Link>
                    </Button>
                </div>
            </div>
            
            {/* Bottom Insight Bar */}
            <div className="relative z-10 bg-white/5 backdrop-blur-sm border-t border-white/5 py-3 px-7 flex justify-between items-center group-hover:bg-white/10 transition-colors">
                <div className="flex items-center gap-2">
                    <Wallet className="size-3 text-primary" />
                    <span className="text-[9px] font-black text-white/60 uppercase tracking-widest">EataPay Secure Ledger</span>
                </div>
                <div className="flex items-center gap-1 text-[9px] font-black text-green-500 uppercase tracking-widest">
                    <ArrowUpRight size={10} /> Active Node
                </div>
            </div>
        </section>
    );
}
