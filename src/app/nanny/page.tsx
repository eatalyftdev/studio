'use client';

import Link from 'next/link';
import { Baby, ShieldCheck, Heart, ArrowRight, Home, Sparkles, Star, Shield } from 'lucide-react';
import { motion } from 'framer-motion';

const FEATURES = [
    { icon: Heart,       title: 'Elite Caregiving',  desc: 'Connect with families seeking professional childcare, cleaning, and hybrid home assistance services.' },
    { icon: Shield,      title: 'Safety Protocol',   desc: 'Every mission is protected by the EataLyft security grid. Real-time check-ins and emergency node support.' },
    { icon: Sparkles,    title: 'Visual Portfolio',  desc: 'Build a high-fidelity profile with verified credentials, parent reviews, and professional certifications.' },
    { icon: Star,        title: 'Tiered Rewards',    desc: 'High-rating caregivers unlock premium mission flows and exclusive loyalty benefits within the LyftCare network.' },
    { icon: Home,        title: 'Local Discovery',   desc: 'Find care opportunities within your immediate operational radius. Minimize travel and maximize impact.' },
    { icon: ShieldCheck, title: 'Secure Yields',     desc: 'Automated settlement to your EataPay wallet upon successful mission completion. Transparent and instant.' },
];

export default function NannyLandingPage() {
    return (
        <div className="min-h-screen bg-[#070707] text-white font-display flex flex-col overflow-x-hidden">

            {/* ── Background ── */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-0 right-0 w-[800px] h-[800px] rounded-full bg-pink-600/5 blur-[120px]" />
                <div className="absolute bottom-0 left-0 w-[600px] h-[600px] rounded-full bg-purple-600/5 blur-[120px]" />
            </div>

            {/* ── Header ── */}
            <header className="relative z-10 px-8 py-6 flex items-center justify-between border-b border-white/[0.05] backdrop-blur-xl bg-black/40">
                <div className="flex items-center gap-3">
                    <div className="size-10 bg-gradient-to-br from-pink-600 to-purple-500 rounded-xl flex items-center justify-center shadow-lg shadow-pink-500/20">
                        <Baby size={20} className="text-white" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-sm font-black tracking-widest text-white uppercase italic leading-none">EataLyft</span>
                        <span className="text-[10px] font-black tracking-[0.3em] text-pink-400 uppercase italic"> LyftCare Hub</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Link href="/nanny/login" className="px-6 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-black uppercase tracking-widest hover:bg-white/10 transition-all">
                        Sign In
                    </Link>
                    <Link href="/nanny/register" className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-pink-600 text-white text-xs font-black uppercase tracking-widest hover:bg-pink-500 transition-all shadow-xl shadow-pink-500/20">
                        Join LyftCare
                    </Link>
                </div>
            </header>

            {/* ── Hero ── */}
            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-24 text-center">
                <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8 }} className="space-y-10 max-w-5xl">
                    
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-pink-500/10 border border-pink-500/20 text-pink-400 text-[10px] font-black tracking-[0.5em] uppercase">
                        <span className="size-1.5 rounded-full bg-pink-400 animate-pulse" />
                        Professional Caregiver Node
                    </div>

                    <h1 className="text-6xl md:text-9xl font-black tracking-tighter leading-[0.8] text-white uppercase italic">
                        Compassionate
                        <span className="block text-transparent bg-clip-text bg-gradient-to-r from-pink-400 to-purple-300">
                            Service
                        </span>
                    </h1>

                    <p className="text-lg md:text-xl text-white/40 max-w-2xl mx-auto leading-relaxed font-medium tracking-wide">
                        The unified platform for elite caregivers in Cameroon. Provide world-class care, manage your schedule, and earn verified income with LyftCare.
                    </p>

                    <div className="flex flex-col sm:flex-row gap-4 justify-center">
                        <Link href="/nanny/register" className="flex items-center justify-center gap-3 px-12 py-6 rounded-2xl bg-pink-600 hover:bg-pink-500 text-white font-black text-xl uppercase tracking-widest transition-all hover:shadow-2xl hover:shadow-pink-500/40 active:scale-[0.98]">
                            Join Network <ArrowRight size={20} />
                        </Link>
                        <Link href="/nanny/login" className="flex items-center justify-center gap-3 px-12 py-6 rounded-2xl bg-white/[0.03] border border-white/10 hover:bg-white/5 text-white font-black text-xl uppercase tracking-widest transition-all active:scale-[0.98]">
                            Member Login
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
                                className="relative group bg-[#0C0C0C] border border-white/[0.05] rounded-[2.5rem] p-10 hover:border-pink-500/40 hover:bg-pink-500/[0.02] transition-all duration-700"
                            >
                                <div className="size-16 rounded-2xl bg-gradient-to-br from-pink-600/20 to-purple-500/10 flex items-center justify-center mb-8 border border-pink-500/20 group-hover:bg-pink-600 transition-colors duration-500">
                                    <Icon size={28} className="text-pink-400 group-hover:text-white transition-colors" />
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
                    <span className="text-[9px] font-black text-pink-500/40 uppercase tracking-[0.6em]">LyftCare Protocol v1.4.2</span>
                </div>
                <div className="flex gap-8">
                    <Link href="/care-terms" className="text-[10px] font-black text-white/10 hover:text-pink-400 transition-colors uppercase tracking-[0.2em]">Caregiver Agreement</Link>
                    <Link href="/safety" className="text-[10px] font-black text-white/10 hover:text-pink-400 transition-colors uppercase tracking-[0.2em]">Safety Protocol</Link>
                </div>
            </footer>
        </div>
    );
}
