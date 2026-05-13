'use client';

import Link from 'next/link';
import { Landmark, ShieldCheck, Zap, ArrowRight, BarChart3, Lock, PieChart, Activity } from 'lucide-react';
import { motion } from 'framer-motion';

const FEATURES = [
    { icon: BarChart3,   title: 'Financial Ledger',  desc: 'Comprehensive oversight of all platform transactions. Monitor inflows, outflows, and regional yields in real-time.' },
    { icon: PieChart,    title: 'Yield Analysis',    desc: 'Advanced fiscal reporting. Analyze commission structures, fee redemptions, and ecosystem growth metrics.' },
    { icon: Zap,         title: 'Instant Settlement', desc: 'Monitor the EataPay settlement grid. Ensure all nodes are synchronized and financial missions are resolved.' },
    { icon: ShieldCheck, title: 'Audit Protocol',    desc: 'End-to-end encrypted financial logs. Every transaction is immutable and verified by the platform security grid.' },
    { icon: Lock,        title: 'Secure Access',     desc: 'Highest tier security clearance required. Multi-factor authentication and role-based terminal encryption.' },
    { icon: Activity,    title: 'System Health',     desc: 'Monitor the fiscal health of the ecosystem. Real-time alerts for budget variances and mission settlement anomalies.' },
];

export default function LedgerLandingPage() {
    return (
        <div className="min-h-screen bg-[#020202] text-white font-display flex flex-col overflow-x-hidden">

            {/* ── Background ── */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-0 right-0 w-[800px] h-[800px] rounded-full bg-emerald-900/5 blur-[120px]" />
                <div className="absolute bottom-0 left-0 w-[600px] h-[600px] rounded-full bg-slate-900/10 blur-[120px]" />
            </div>

            {/* ── Header ── */}
            <header className="relative z-10 px-8 py-6 flex items-center justify-between border-b border-white/[0.05] backdrop-blur-xl bg-black/40">
                <div className="flex items-center gap-3">
                    <div className="size-10 bg-gradient-to-br from-emerald-700 to-slate-900 rounded-xl flex items-center justify-center shadow-lg shadow-black/50">
                        <Landmark size={20} className="text-white" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-sm font-black tracking-widest text-white uppercase italic leading-none">EataLyft</span>
                        <span className="text-[10px] font-black tracking-[0.3em] text-emerald-400 uppercase italic"> Fiscal Ledger</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Link href="/ledger/login" className="flex items-center gap-2 px-8 py-3 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-black uppercase tracking-widest hover:bg-white/10 transition-all shadow-xl">
                        Accountant Login <ArrowRight size={14} />
                    </Link>
                </div>
            </header>

            {/* ── Hero ── */}
            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-24 text-center">
                <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8 }} className="space-y-10 max-w-5xl">
                    
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[10px] font-black tracking-[0.5em] uppercase">
                        <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        Financial Oversight Terminal
                    </div>

                    <h1 className="text-6xl md:text-9xl font-black tracking-tighter leading-[0.8] text-white uppercase italic">
                        Fiscal
                        <span className="block text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-emerald-100">
                            Authority
                        </span>
                    </h1>

                    <p className="text-lg md:text-xl text-white/40 max-w-2xl mx-auto leading-relaxed font-medium tracking-wide">
                        The central accounting hub for the EataLyft ecosystem. Manage platform finances, analyze yields, and ensure fiscal integrity across all regional nodes.
                    </p>

                    <div className="flex justify-center">
                        <Link href="/ledger/login" className="flex items-center justify-center gap-3 px-16 py-6 rounded-2xl bg-emerald-600 text-white font-black text-xl uppercase tracking-[0.2em] transition-all hover:shadow-[0_0_40px_rgba(16,185,129,0.1)] active:scale-[0.98]">
                            Enter Ledger Terminal <ArrowRight size={24} />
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
                                className="relative group bg-[#0C0C0C] border border-white/[0.05] rounded-[2.5rem] p-10 hover:border-emerald-500/40 hover:bg-emerald-500/[0.01] transition-all duration-700"
                            >
                                <div className="size-16 rounded-2xl bg-emerald-900/20 flex items-center justify-center mb-8 border border-emerald-500/20 group-hover:bg-emerald-600 group-hover:text-white transition-colors duration-500">
                                    <Icon size={28} className="text-emerald-400 group-hover:text-white transition-colors" />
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
                    <span className="text-[9px] font-black text-emerald-500/40 uppercase tracking-[0.6em]">Ledger Protocol v4.2.1</span>
                </div>
                <div className="flex gap-8">
                    <Link href="/fiscal-policy" className="text-[10px] font-black text-white/10 hover:text-emerald-400 transition-colors uppercase tracking-[0.2em]">Fiscal Policy</Link>
                    <Link href="/ledger-support" className="text-[10px] font-black text-white/10 hover:text-emerald-400 transition-colors uppercase tracking-[0.2em]">Authority Support</Link>
                </div>
            </footer>
        </div>
    );
}
