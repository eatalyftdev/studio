'use client';

import Link from 'next/link';
import { TrendingUp, DollarSign, Star, Megaphone, ArrowRight, Sparkles, Tag, Shield } from 'lucide-react';
import { motion } from 'framer-motion';

const FEATURES = [
    { icon: Tag,        title: 'Promo Campaigns',   desc: 'Create and deploy custom discount codes. Earn 65% of every redemption automatically credited to your EataPay wallet.' },
    { icon: TrendingUp, title: 'Growth Analytics',  desc: 'Track redemption velocity, conversion rates, and audience reach across all your promo nodes in real time.' },
    { icon: DollarSign, title: 'Instant Earnings',  desc: 'Yields are calculated upon final mission settlement and credited instantly. Withdraw anytime with a single tap.' },
    { icon: Megaphone,  title: 'Brand Deals',       desc: 'Connect with verified brands for paid sponsorships, performance campaigns, and co-marketing opportunities.' },
    { icon: Star,       title: 'Creator Rewards',   desc: 'Earn EataPoints, unlock tier bonuses, and get exclusive perks based on your impact score and follower reach.' },
    { icon: Shield,     title: 'Secure Protocol',   desc: 'All codes are end-to-end encrypted. Yields are verified and audited on the EataLyft financial ledger.' },
];

export default function CreatorsLandingPage() {
    return (
        <div className="min-h-screen bg-[#070707] text-white font-display flex flex-col overflow-x-hidden">

            {/* ── Ambient background ── */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute -top-60 -right-60 w-[800px] h-[800px] rounded-full bg-fuchsia-600/8 blur-3xl" />
                <div className="absolute bottom-0 -left-40 w-[600px] h-[600px] rounded-full bg-pink-600/6 blur-3xl" />
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] rounded-full bg-purple-600/5 blur-3xl" />
            </div>

            {/* ── Header ── */}
            <header className="relative z-10 px-6 md:px-10 py-5 flex items-center justify-between border-b border-white/[0.05]">
                <div className="flex items-center gap-3">
                    <div className="size-10 bg-gradient-to-br from-fuchsia-500 to-pink-600 rounded-2xl flex items-center justify-center shadow-xl shadow-fuchsia-500/25">
                        <Sparkles size={18} className="text-white" />
                    </div>
                    <div>
                        <span className="text-[15px] font-black tracking-tight text-white">EataLyft</span>
                        <span className="text-[15px] font-black tracking-tight text-fuchsia-400"> Creators</span>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Link href="/signup/influencer"
                        className="hidden sm:flex items-center px-4 py-2 rounded-xl text-white/50 hover:text-white text-sm font-bold transition-colors">
                        Apply
                    </Link>
                    <Link href="/creators/login"
                        className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white text-sm font-bold hover:opacity-90 transition-all shadow-lg shadow-fuchsia-500/20">
                        Sign In <ArrowRight size={14} />
                    </Link>
                </div>
            </header>

            {/* ── Hero ── */}
            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-20 md:py-28 text-center">
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}
                    className="space-y-6 max-w-3xl">

                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-fuchsia-500/10 border border-fuchsia-500/20 text-fuchsia-300 text-[11px] font-black tracking-[0.3em] uppercase">
                        <span className="size-1.5 rounded-full bg-fuchsia-400 animate-pulse" />
                        Creator &amp; Influencer Studio
                    </div>

                    <h1 className="text-5xl md:text-7xl font-black tracking-tighter leading-[0.9] text-white">
                        Turn Influence
                        <span className="block bg-gradient-to-r from-fuchsia-400 via-pink-400 to-purple-400 bg-clip-text text-transparent">
                            Into Income
                        </span>
                    </h1>

                    <p className="text-lg text-white/40 max-w-xl mx-auto leading-relaxed">
                        The unified monetization hub for EataLyft creators and influencers. Deploy promo campaigns, earn brand deals, and track your performance — all in one portal.
                    </p>

                    <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                        <Link href="/creators/login"
                            className="flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-pink-600 hover:opacity-90 text-white font-black text-base transition-all hover:-translate-y-0.5 hover:shadow-2xl hover:shadow-fuchsia-500/30 active:scale-[0.98]">
                            Enter Studio <ArrowRight size={18} />
                        </Link>
                        <Link href="/signup/influencer"
                            className="flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-white/[0.05] border border-white/10 hover:bg-white/10 text-white font-black text-base transition-all active:scale-[0.98]">
                            Apply as Creator
                        </Link>
                    </div>
                </motion.div>
            </main>

            {/* ── Features ── */}
            <section className="relative z-10 px-6 md:px-10 pb-20">
                <div className="max-w-5xl mx-auto">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {FEATURES.map(({ icon: Icon, title, desc }, i) => (
                            <motion.div key={title}
                                initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.08 }}
                                className="relative group bg-[#111] border border-white/[0.07] rounded-2xl p-5 hover:border-fuchsia-500/25 hover:bg-fuchsia-500/[0.03] transition-all duration-300">
                                <div className="size-10 rounded-xl bg-fuchsia-500/15 border border-fuchsia-500/20 flex items-center justify-center mb-4">
                                    <Icon size={16} className="text-fuchsia-400" />
                                </div>
                                <h3 className="text-[14px] font-black text-white mb-1.5">{title}</h3>
                                <p className="text-[12px] text-white/35 leading-relaxed">{desc}</p>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </section>

            {/* ── Footer ── */}
            <footer className="relative z-10 px-6 py-5 border-t border-white/[0.05] flex flex-col sm:flex-row items-center justify-between gap-2">
                <p className="text-[10px] text-white/20 font-bold uppercase tracking-widest">© 2026 EataLyft · Creator Protocol</p>
                <p className="text-[10px] text-white/20 font-bold uppercase tracking-widest">Cameroon · AM-04</p>
            </footer>
        </div>
    );
}
