'use client';

/**
 * @fileOverview Horizon Cinematic Launch Terminal.
 * Featuring high-fidelity real-time countdown sync and auto-redirection logic.
 * Synchronized with the EataSync system settings.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { Rocket, ShieldCheck, Globe, Activity, Facebook, Twitter, Instagram, Mail } from 'lucide-react';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { PlaceHolderImages } from '@/lib/placeholder-images';

type LaunchConfig = {
    enabled: boolean;
    targetDate: any;
    title: string;
    subtitle: string;
}

const CountdownBox = ({ value, label, color = "text-primary" }: { value: number, label: string, color?: string }) => (
    <div className="flex flex-col items-center gap-4">
        <div className="relative group">
            <div className="absolute inset-0 bg-primary/10 rounded-[2rem] blur-2xl group-hover:bg-primary/20 transition-all duration-700"></div>
            <div className="relative w-20 h-24 md:w-28 md:h-32 bg-card/40 backdrop-blur-3xl border border-white/10 rounded-[2rem] flex items-center justify-center shadow-2xl overflow-hidden">
                <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent"></div>
                <span className={cn("text-4xl md:text-5xl font-black tracking-tighter leading-none relative z-10", color)}>
                    {String(value).padStart(2, '0')}
                </span>
                <div className="absolute bottom-0 left-0 w-full h-1 bg-primary/20"></div>
            </div>
        </div>
        <span className="text-[10px] md:text-xs font-black uppercase tracking-[0.3em] text-muted-foreground opacity-60">{label}</span>
    </div>
);

export default function LaunchTerminal() {
    const router = useRouter();
    const firestore = useFirestore();
    const heroImage = PlaceHolderImages.find(img => img.id === 'hero-background');

    const launchRef = useMemoFirebase(() => {
        if (!firestore) return null;
        return doc(firestore, 'system/settings/launch', 'countdown');
    }, [firestore]);

    const { data: launch, isLoading } = useDoc<LaunchConfig>(launchRef);

    const [timeLeft, setTimeLeft] = useState({
        years: 0, months: 0, weeks: 0, days: 0, hours: 0, minutes: 0, seconds: 0
    });

    useEffect(() => {
        if (!launch?.targetDate) return;

        const target = launch.targetDate.toDate ? launch.targetDate.toDate() : new Date(launch.targetDate.seconds * 1000);

        const interval = setInterval(() => {
            const now = new Date();
            const difference = target.getTime() - now.getTime();

            if (difference <= 0) {
                clearInterval(interval);
                router.replace('/');
                return;
            }

            // High-fidelity time decomposition
            const years = Math.floor(difference / (1000 * 60 * 60 * 24 * 365));
            const months = Math.floor((difference % (1000 * 60 * 60 * 24 * 365)) / (1000 * 60 * 60 * 24 * 30));
            const weeks = Math.floor((difference % (1000 * 60 * 60 * 24 * 30)) / (1000 * 60 * 60 * 24 * 7));
            const days = Math.floor((difference % (1000 * 60 * 60 * 24 * 7)) / (1000 * 60 * 60 * 24));
            const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
            const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((difference % (1000 * 60)) / 1000);

            setTimeLeft({ years, months, weeks, days, hours, minutes, seconds });
        }, 1000);

        return () => clearInterval(interval);
    }, [launch, router]);

    if (isLoading) return <LoadingSpinner />;

    return (
        <div className="relative min-h-screen w-full flex flex-col items-center justify-center overflow-hidden bg-[#1c2434] font-display selection:bg-primary selection:text-white">
            {/* Background Architecture */}
            <div className="absolute inset-0 z-0">
                {heroImage && (
                    <Image 
                        src={heroImage.imageUrl} 
                        alt="" 
                        fill 
                        className="object-cover opacity-20 grayscale scale-110 animate-[pulse_10s_ease-in-out_infinite]" 
                        priority
                    />
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-[#1c2434] via-transparent to-[#1c2434] opacity-80"></div>
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary/10 via-transparent to-transparent"></div>
            </div>

            <main className="relative z-10 w-full max-w-5xl px-6 flex flex-col items-center text-center space-y-16 animate-in fade-in duration-1000">
                
                {/* Branding Node */}
                <div className="space-y-6">
                    <div className="flex items-center justify-center gap-4">
                        <div className="size-16 rounded-[1.5rem] bg-primary flex items-center justify-center shadow-2xl shadow-primary/40 rotate-3">
                            <Rocket className="text-white size-10" />
                        </div>
                        <div className="text-left">
                            <h1 className="text-2xl font-black tracking-tighter text-white uppercase leading-none">EATALYFT</h1>
                            <p className="text-[10px] font-black text-primary tracking-[0.4em] uppercase mt-1">Horizon Protocol</p>
                        </div>
                    </div>
                    
                    <div className="space-y-4 max-w-3xl mx-auto">
                        <h2 className="text-5xl md:text-8xl font-black tracking-tighter text-white uppercase leading-[0.85] text-balance">
                            {launch?.title || 'Something Big <br/> is Coming'}
                        </h2>
                        <p className="text-sm md:text-lg font-medium text-slate-400 max-w-xl mx-auto leading-relaxed uppercase tracking-widest opacity-80">
                            {launch?.subtitle || 'Preparing for the ultimate urban mobility shift. The grid is synchronizing.'}
                        </p>
                    </div>
                </div>

                {/* Countdown Registry */}
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-6 md:gap-8 w-full max-w-4xl">
                    <CountdownBox value={timeLeft.years} label="Years" />
                    <CountdownBox value={timeLeft.months} label="Months" />
                    <CountdownBox value={timeLeft.weeks} label="Weeks" />
                    <CountdownBox value={timeLeft.days} label="Days" />
                    <CountdownBox value={timeLeft.hours} label="Hours" />
                    <CountdownBox value={timeLeft.minutes} label="Minutes" />
                    <CountdownBox value={timeLeft.seconds} label="Seconds" color="text-white" />
                </div>

                {/* Communication Nodes */}
                <div className="pt-10 flex flex-col items-center gap-10">
                    <div className="flex items-center gap-8">
                        {[
                            { icon: Facebook, href: "https://facebook.com/eatalyft" },
                            { icon: Twitter, href: "https://twitter.com/eatalyft" },
                            { icon: Instagram, href: "https://instagram.com/eatalyft" },
                            { icon: Mail, href: "mailto:support@eatalyft.cm" }
                        ].map((social, i) => (
                            <a 
                                key={i} 
                                href={social.href} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="size-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-400 hover:bg-primary hover:text-white hover:border-primary transition-all duration-500 hover:scale-110"
                            >
                                <social.icon size={20} />
                            </a>
                        ))}
                    </div>

                    <div className="flex items-center gap-4 px-8 py-3 rounded-full bg-white/5 backdrop-blur-xl border border-white/10">
                        <ShieldCheck size={16} className="text-primary" />
                        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-500">Node Cluster Sync: AM-04-LIVE</span>
                    </div>
                </div>
            </main>

            {/* Footer Manifest */}
            <footer className="absolute bottom-10 left-0 right-0 flex justify-center opacity-20 pointer-events-none">
                <p className="text-[10px] font-black uppercase tracking-[0.5em] text-white">© {new Date().getFullYear()} EATALYFT TECHNOLOGIES LTD</p>
            </footer>
        </div>
    );
}
