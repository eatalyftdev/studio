'use client';

import Link from 'next/link';
import { Radio, ShieldCheck, Zap, ArrowRight, Map, Globe, BarChart3, Users } from 'lucide-react';
import { motion } from 'framer-motion';

const FEATURES = [
    { icon: Map,         title: 'Fleet Dispatch',    desc: 'Coordinate and deploy logistics assets in real-time. Full visibility across the regional grid.' },
    { icon: BarChart3,   title: 'Mission Manifest',  desc: 'Monitor every mission from inception to settlement. High-fidelity tracking and precision logs.' },
    { icon: Zap,         title: 'Priority Routing',  desc: 'AI-assisted routing for maximum efficiency. Reduce latency and optimize delivery velocity.' },
    { icon: Radio,       title: 'Live Comms',        desc: 'Direct communication node with all active fleet agents. Instant updates and mission re-routing.' },
    { icon: Users,       title: 'Operator Hub',      desc: 'Centralized command for dispatch professionals. Scale your logistics operations with ease.' },
    { icon: ShieldCheck, title: 'Secure Protocol',   desc: 'Every dispatch action is recorded in the platform ledger. Audited and verified security.' },
];

export default function DispatchLandingPage() {
    return (
        <div className="min-h-screen bg-[#030303] text-white font-display flex flex-col overflow-x-hidden">

            {/* ── Background ── */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-0 right-0 w-[800px] h-[800px] rounded-full bg-slate-600/5 blur-[120px]" />
                <div className="absolute bottom-0 left-0 w-[600px] h-[600px] rounded-full bg-blue-900/5 blur-[120px]" />
            </div>

            {/* ── Header ── */}
            <header className="relative z-10 px-8 py-6 flex items-center justify-between border-b border-white/[0.05] backdrop-blur-xl bg-black/40">
                <div className="flex items-center gap-3">
                    <div className="size-10 bg-gradient-to-br from-slate-600 to-slate-800 rounded-xl flex items-center justify-center shadow-lg shadow-black/50">
                        <Radio size={20} className="text-white" />
                    </div>
                    <div className="flex flex-col">
                        <span className="text-sm font-black tracking-widest text-white uppercase italic leading-none">EataLyft</span>
                        <span className="text-[10px] font-black tracking-[0.3em] text-slate-400 uppercase italic"> Dispatch Command</span>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <Link href="/dispatch/login" className="flex items-center gap-2 px-8 py-3 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-black uppercase tracking-widest hover:bg-white/10 transition-all shadow-xl">
                        Operator Login <ArrowRight size={14} />
                    </Link>
                </div>
            </header>

            {/* ── Hero ── */}
            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-24 text-center">
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="space-y-10 max-w-5xl">
                    
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 text-white/40 text-[10px] font-black tracking-[0.5em] uppercase">
                        <span className="size-1.5 rounded-full bg-white/20 animate-pulse" />
                        Logistics Command Node
                    </div>

                    <h1 className="text-6xl md:text-9xl font-black tracking-tighter leading-[0.8] text-white uppercase italic">
                        Mission
                        <span className="block text-transparent bg-clip-text bg-gradient-to-r from-slate-400 to-slate-100">
                            Control
                        </span>
                    </h1>

                    <p className="text-lg md:text-xl text-white/40 max-w-2xl mx-auto leading-relaxed font-medium tracking-wide">
                        The ultimate dispatch terminal for EataLyft logistics. Coordinate, track, and optimize fleet missions with high-fidelity precision.
                    </p>

                    <div className="flex justify-center">
                        <Link href="/dispatch/login" className="flex items-center justify-center gap-3 px-16 py-6 rounded-2xl bg-white text-black font-black text-xl uppercase tracking-[0.2em] transition-all hover:shadow-[0_0_40px_rgba(255,255,255,0.1)] active:scale-[0.98]">
                            Enter Command Center <ArrowRight size={24} />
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
                                className="relative group bg-[#0C0C0C] border border-white/[0.05] rounded-[2.5rem] p-10 hover:border-white/20 hover:bg-white/[0.01] transition-all duration-700"
                            >
                                <div className="size-16 rounded-2xl bg-white/5 flex items-center justify-center mb-8 border border-white/10 group-hover:bg-white group-hover:text-black transition-colors duration-500">
                                    <Icon size={28} className="text-white/40 group-hover:text-black transition-colors" />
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
                    <span className="text-[9px] font-black text-white/10 uppercase tracking-[0.6em]">Dispatch Protocol v3.0.4</span>
                </div>
                <div className="flex gap-8">
                    <Link href="/protocol" className="text-[10px] font-black text-white/10 hover:text-white transition-colors uppercase tracking-[0.2em]">Operator Protocol</Link>
                    <Link href="/command-support" className="text-[10px] font-black text-white/10 hover:text-white transition-colors uppercase tracking-[0.2em]">Command Support</Link>
                </div>
            </footer>
        </div>
    );
}
