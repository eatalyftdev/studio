'use client';

import Link from 'next/link';
import { Wrench, ShieldCheck, Zap, ArrowRight, Hammer, Users, Star, Tool } from 'lucide-react';
import { motion } from 'framer-motion';

const FEATURES = [
    { icon: Hammer,      title: 'FixHub Network',    desc: 'Connect your professional skills to thousands of clients needing technical services, repairs, and installations.' },
    { icon: Zap,         title: 'Instant Missions',  desc: 'Receive mission requests in real-time. Accept, deploy, and complete jobs with full platform synchronization.' },
    { icon: ShieldCheck, title: 'Identity Verified', desc: 'Join an elite circle of verified professional nodes. Build your rating and unlock premium service tiers.' },
    { icon: Users,       title: 'Smart Matching',    desc: 'Our AI grid matches you with missions in your technical vertical and within your operational radius.' },
    { icon: Star,        title: 'Yield Multipliers', desc: 'High-performing nodes earn more. Maintain 5-star synchronization to unlock priority mission flow.' },
    { icon: Wrench,      title: 'Secure Payouts',    desc: 'Every mission is protected by the EataLyft ledger. Yields are settled instantly upon client verification.' },
];

export default function HandymanLandingPage() {
    return (
        <div className="min-h-screen bg-[#050505] text-white font-display flex flex-col overflow-x-hidden">

            {/* ── Background ── */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-0 right-0 w-[800px] h-[800px] rounded-full bg-amber-600/5 blur-[120px]" />
                <div className="absolute bottom-0 left-0 w-[600px] h-[600px] rounded-full bg-orange-600/5 blur-[120px]" />
            </div>

            {/* ── Header ── */}
            <header className="relative z-10 px-8 py-6 flex items-center justify-between border-b border-white/[0.05] backdrop-blur-xl bg-black/40">
                <div className="flex items-center gap-3">
                    <div className="size-10 bg-gradient-to-br from-amber-600 to-orange-500 rounded-xl flex items-center justify-center shadow-lg shadow-amber-500/20">
                        <Wrench size={20} className="text-white" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-sm font-black tracking-widest text-white uppercase italic leading-none">EataLyft</span>
                        <span className="text-[10px] font-black tracking-[0.3em] text-amber-400 uppercase italic"> Professional Pro</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Link href="/handyman/login" className="px-6 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-black uppercase tracking-widest hover:bg-white/10 transition-all">
                        Sign In
                    </Link>
                    <Link href="/handyman/register" className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-amber-600 text-white text-xs font-black uppercase tracking-widest hover:bg-amber-500 transition-all shadow-xl shadow-amber-500/20">
                        Pro Registration
                    </Link>
                </div>
            </header>

            {/* ── Hero ── */}
            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-24 text-center">
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="space-y-10 max-w-5xl">
                    
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-black tracking-[0.5em] uppercase">
                        <span className="size-1.5 rounded-full bg-amber-400 animate-pulse" />
                        Professional Service Node
                    </div>

                    <h1 className="text-6xl md:text-9xl font-black tracking-tighter leading-[0.8] text-white uppercase italic">
                        Technical
                        <span className="block text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-yellow-300">
                            Precision
                        </span>
                    </h1>

                    <p className="text-lg md:text-xl text-white/40 max-w-2xl mx-auto leading-relaxed font-medium tracking-wide">
                        Join FixHub — Cameroon's elite network of technical professionals. Monetize your skills, reach verified clients, and scale your service business.
                    </p>

                    <div className="flex flex-col sm:flex-row gap-4 justify-center">
                        <Link href="/handyman/register" className="flex items-center justify-center gap-3 px-12 py-6 rounded-2xl bg-amber-600 hover:bg-amber-500 text-white font-black text-xl uppercase tracking-widest transition-all hover:shadow-2xl hover:shadow-amber-500/40 active:scale-[0.98]">
                            Apply as Pro <ArrowRight size={20} />
                        </Link>
                        <Link href="/handyman/login" className="flex items-center justify-center gap-3 px-12 py-6 rounded-2xl bg-white/[0.03] border border-white/10 hover:bg-white/5 text-white font-black text-xl uppercase tracking-widest transition-all active:scale-[0.98]">
                            Pro Dashboard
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
                                className="relative group bg-[#0C0C0C] border border-white/[0.05] rounded-[2.5rem] p-10 hover:border-amber-500/40 hover:bg-amber-500/[0.02] transition-all duration-700"
                            >
                                <div className="size-16 rounded-2xl bg-gradient-to-br from-amber-600/20 to-orange-500/10 flex items-center justify-center mb-8 border border-amber-500/20 group-hover:bg-amber-600 transition-colors duration-500">
                                    <Icon size={28} className="text-amber-400 group-hover:text-white transition-colors" />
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
                    <span className="text-[9px] font-black text-amber-500/40 uppercase tracking-[0.6em]">FixHub Protocol v1.9.3</span>
                </div>
                <div className="flex gap-8">
                    <Link href="/pro-agreement" className="text-[10px] font-black text-white/10 hover:text-amber-400 transition-colors uppercase tracking-[0.2em]">Pro Agreement</Link>
                    <Link href="/help" className="text-[10px] font-black text-white/10 hover:text-amber-400 transition-colors uppercase tracking-[0.2em]">Help Terminal</Link>
                </div>
            </footer>
        </div>
    );
}
