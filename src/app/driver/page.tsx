'use client';

import Link from 'next/link';
import { Car, ShieldCheck, DollarSign, Zap, ArrowRight, Navigation, Clock, Star } from 'lucide-react';
import { motion } from 'framer-motion';

const FEATURES = [
    { icon: DollarSign,  title: 'Maximum Yields',      desc: 'Keep 100% of your tips and enjoy competitive base rates with dynamic multiplier bonuses during peak hours.' },
    { icon: Clock,       title: 'Absolute Autonomy',   desc: 'Drive when you want, where you want. No mandatory shifts — you control your deployment schedule.' },
    { icon: Navigation,  title: 'Precision Routing',   desc: 'Integrated AI-powered ride grid ensures the shortest paths and maximum passenger volume per hour.' },
    { icon: ShieldCheck, title: 'Safe Guard Protocol', desc: 'Every trip is end-to-end encrypted and tracked via satellite for maximum safety of both driver and node.' },
    { icon: Star,        title: 'Elite Status',        desc: 'Earn EataPoints for every successful mission and unlock tier bonuses, fuel discounts, and repair vouchers.' },
    { icon: Zap,         title: 'Instant Payouts',     desc: 'Your earnings are settled instantly to your EataPay wallet upon mission completion. Cash out anytime.' },
];

export default function DriverLandingPage() {
    return (
        <div className="min-h-screen bg-[#050505] text-white font-display flex flex-col overflow-x-hidden">

            {/* ── Ambient background ── */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute -top-60 -right-60 w-[800px] h-[800px] rounded-full bg-red-600/5 blur-[120px]" />
                <div className="absolute bottom-0 -left-40 w-[600px] h-[600px] rounded-full bg-primary/5 blur-[120px]" />
            </div>

            {/* ── Header ── */}
            <header className="relative z-10 px-6 md:px-10 py-6 flex items-center justify-between border-b border-white/[0.05] backdrop-blur-md bg-black/20">
                <div className="flex items-center gap-3">
                    <div className="size-10 bg-primary rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/30">
                        <Car size={20} className="text-white" />
                    </div>
                    <div>
                        <span className="text-[15px] font-black tracking-tight text-white uppercase italic">EataLyft</span>
                        <span className="text-[15px] font-black tracking-tight text-primary uppercase italic"> Driver</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Link href="/driver/login"
                        className="px-6 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm font-bold hover:bg-white/10 transition-all">
                        Sign In
                    </Link>
                    <Link href="/driver/onboarding"
                        className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-black uppercase tracking-widest hover:bg-red-600 transition-all shadow-lg shadow-primary/20">
                        Join Fleet
                    </Link>
                </div>
            </header>

            {/* ── Hero ── */}
            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-24 md:py-32 text-center">
                <motion.div 
                    initial={{ opacity: 0, y: 30 }} 
                    animate={{ opacity: 1, y: 0 }} 
                    transition={{ duration: 0.8, ease: "easeOut" }}
                    className="space-y-8 max-w-4xl"
                >
                    <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-black tracking-[0.4em] uppercase">
                        <span className="size-2 rounded-full bg-primary animate-pulse" />
                        Ride-Hailing Fleet Registry
                    </div>

                    <h1 className="text-6xl md:text-8xl font-black tracking-tighter leading-[0.85] text-white uppercase italic">
                        Own Your
                        <span className="block text-primary">
                            Velocity
                        </span>
                    </h1>

                    <p className="text-lg md:text-xl text-white/40 max-w-2xl mx-auto leading-relaxed font-medium">
                        Join Cameroon's most advanced mobility network. Drive with EataLyft and turn every passenger trip into high-yield revenue.
                    </p>

                    <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
                        <Link href="/driver/onboarding"
                            className="flex items-center justify-center gap-3 px-10 py-5 rounded-2xl bg-primary hover:bg-red-600 text-white font-black text-lg uppercase tracking-widest transition-all hover:-translate-y-1 shadow-2xl shadow-primary/40 active:scale-[0.98]">
                            Start Onboarding <ArrowRight size={20} />
                        </Link>
                        <Link href="/driver/login"
                            className="flex items-center justify-center gap-3 px-10 py-5 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-white font-black text-lg uppercase tracking-widest transition-all active:scale-[0.98]">
                            Enter Dashboard
                        </Link>
                    </div>
                </motion.div>
            </main>

            {/* ── Features Grid ── */}
            <section className="relative z-10 px-6 md:px-10 pb-32">
                <div className="max-w-6xl mx-auto">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {FEATURES.map(({ icon: Icon, title, desc }, i) => (
                            <motion.div key={title}
                                initial={{ opacity: 0, y: 20 }} 
                                whileInView={{ opacity: 1, y: 0 }} 
                                viewport={{ once: true }}
                                transition={{ delay: i * 0.1 }}
                                className="relative group bg-[#0A0A0A] border border-white/[0.05] rounded-[2rem] p-8 hover:border-primary/30 hover:bg-primary/[0.02] transition-all duration-500 overflow-hidden"
                            >
                                <div className="absolute top-0 left-0 w-1 h-0 bg-primary group-hover:h-full transition-all duration-500" />
                                <div className="size-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-primary group-hover:text-white transition-all duration-500">
                                    <Icon size={24} className="text-primary group-hover:text-white transition-colors" />
                                </div>
                                <h3 className="text-xl font-black text-white mb-3 uppercase italic tracking-tight">{title}</h3>
                                <p className="text-sm text-white/40 leading-relaxed font-medium">{desc}</p>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── Footer ── */}
            <footer className="relative z-10 px-10 py-8 border-t border-white/[0.05] bg-black/40 backdrop-blur-lg flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black text-white/20 uppercase tracking-[0.3em]">© 2026 EataLyft Technologies Ltd</span>
                    <span className="text-[10px] text-white/10">•</span>
                    <span className="text-[10px] font-black text-primary/40 uppercase tracking-[0.3em]">Fleet Management Unit</span>
                </div>
                <div className="flex gap-6">
                    <Link href="/terms" className="text-[10px] font-black text-white/20 hover:text-primary transition-colors uppercase tracking-widest">Driver Agreement</Link>
                    <Link href="/privacy" className="text-[10px] font-black text-white/20 hover:text-primary transition-colors uppercase tracking-widest">Fleet Privacy</Link>
                </div>
            </footer>
        </div>
    );
}
