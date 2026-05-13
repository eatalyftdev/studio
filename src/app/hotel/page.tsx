'use client';

import Link from 'next/link';
import { Building, ShieldCheck, Zap, ArrowRight, BedDouble, Globe, BarChart3, Star } from 'lucide-react';
import { motion } from 'framer-motion';

const FEATURES = [
    { icon: Building,    title: 'Hospitality Node',  desc: 'Register your hotel, villa, or service apartment with the EataLyft hospitality cluster and reach global travelers.' },
    { icon: BarChart3,   title: 'Revenue Ledger',    desc: 'Advanced financial monitoring. Track bookings, yields, and occupancy trends with high-fidelity analytics.' },
    { icon: Zap,         title: 'Instant Booking',   desc: 'Sync your inventory in real-time. Missions are booked and settled instantly via the EataPay financial grid.' },
    { icon: Globe,       title: 'Global Visibility', desc: 'Your property is projected across the EataLyft ecosystem, reaching users across all regional hubs.' },
    { icon: Star,        title: 'Tiered Rating',     desc: 'Verified properties earn the "Elite Stay" badge, unlocking priority placement and higher conversion nodes.' },
    { icon: ShieldCheck, title: 'Secure Protocol',   desc: 'Every reservation is end-to-end encrypted and verified. Direct settlement to your hospitality wallet.' },
];

export default function HotelLandingPage() {
    return (
        <div className="min-h-screen bg-[#050505] text-white font-display flex flex-col overflow-x-hidden">

            {/* ── Background ── */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-0 right-0 w-[800px] h-[800px] rounded-full bg-indigo-600/5 blur-[120px]" />
                <div className="absolute bottom-0 left-0 w-[600px] h-[600px] rounded-full bg-violet-600/5 blur-[120px]" />
            </div>

            {/* ── Header ── */}
            <header className="relative z-10 px-8 py-6 flex items-center justify-between border-b border-white/[0.05] backdrop-blur-xl bg-black/40">
                <div className="flex items-center gap-3">
                    <div className="size-10 bg-gradient-to-br from-indigo-600 to-violet-500 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
                        <Building size={20} className="text-white" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-sm font-black tracking-widest text-white uppercase italic leading-none">EataLyft</span>
                        <span className="text-[10px] font-black tracking-[0.3em] text-indigo-400 uppercase italic"> Hospitality Hub</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Link href="/hotel/login" className="px-6 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-black uppercase tracking-widest hover:bg-white/10 transition-all">
                        Sign In
                    </Link>
                    <Link href="/hotel/register" className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black uppercase tracking-widest hover:bg-indigo-500 transition-all shadow-xl shadow-indigo-500/20">
                        Register Stay
                    </Link>
                </div>
            </header>

            {/* ── Hero ── */}
            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-24 text-center">
                <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8 }} className="space-y-10 max-w-5xl">
                    
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-[10px] font-black tracking-[0.5em] uppercase">
                        <span className="size-1.5 rounded-full bg-indigo-400 animate-pulse" />
                        Hospitality Infrastructure Node
                    </div>

                    <h1 className="text-6xl md:text-9xl font-black tracking-tighter leading-[0.8] text-white uppercase italic">
                        Elite
                        <span className="block text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-violet-300">
                            Hospitality
                        </span>
                    </h1>

                    <p className="text-lg md:text-xl text-white/40 max-w-2xl mx-auto leading-relaxed font-medium tracking-wide">
                        Connect your property to Cameroon's premier hospitality grid. Manage bookings, optimize revenue, and welcome the world with EataLyft Stays.
                    </p>

                    <div className="flex flex-col sm:flex-row gap-4 justify-center">
                        <Link href="/hotel/register" className="flex items-center justify-center gap-3 px-12 py-6 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-black text-xl uppercase tracking-widest transition-all hover:shadow-2xl hover:shadow-indigo-500/40 active:scale-[0.98]">
                            Join Network <ArrowRight size={20} />
                        </Link>
                        <Link href="/hotel/login" className="flex items-center justify-center gap-3 px-12 py-6 rounded-2xl bg-white/[0.03] border border-white/10 hover:bg-white/5 text-white font-black text-xl uppercase tracking-widest transition-all active:scale-[0.98]">
                            Manager Login
                        </Link>
                    </div>
                </motion.div>
            </main>

            {/* ── Features ── */}
            <section className="relative z-10 px-8 pb-32">
                <div className="max-w-7xl mx-auto">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-8">
                        {FEATURES.map(({ icon: Icon, title, desc }, i) => (
                            <motion.div key={title} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}
                                className="relative group bg-[#0C0C0C] border border-white/[0.05] rounded-[2.5rem] p-10 hover:border-indigo-500/40 hover:bg-indigo-500/[0.02] transition-all duration-700"
                            >
                                <div className="size-16 rounded-2xl bg-gradient-to-br from-indigo-600/20 to-violet-500/10 flex items-center justify-center mb-8 border border-indigo-500/20 group-hover:bg-indigo-600 transition-colors duration-500">
                                    <Icon size={28} className="text-indigo-400 group-hover:text-white transition-colors" />
                                </div>
                                <h3 className="text-2xl font-black text-white mb-4 uppercase tracking-tighter italic">{title}</h3>
                                <p className="text-base text-white/30 leading-relaxed font-medium">{desc}</p>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── Footer ── */}
            <footer className="relative z-10 px-10 py-10 border-t border-white/[0.05] flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-black text-white/20 uppercase tracking-[0.4em]">© 2026 EataLyft Technologies Ltd</span>
                    <span className="text-[9px] font-black text-indigo-500/40 uppercase tracking-[0.6em]">Hospitality Protocol v2.1.0</span>
                </div>
                <div className="flex gap-8">
                    <Link href="/hotel-policy" className="text-[10px] font-black text-white/10 hover:text-indigo-400 transition-colors uppercase tracking-[0.2em]">Property Agreement</Link>
                    <Link href="/hospitality-support" className="text-[10px] font-black text-white/10 hover:text-indigo-400 transition-colors uppercase tracking-[0.2em]">Support Terminal</Link>
                </div>
            </footer>
        </div>
    );
}
