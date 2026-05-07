'use client';

import Link from 'next/link';
import { Map, Activity, Radio, Clock, ArrowRight, Zap } from 'lucide-react';

const features = [
    { icon: Map,      title: 'Tactical Radar',    desc: 'Watch every active driver and delivery in real time on a live city-wide map with sub-second updates.' },
    { icon: Activity, title: 'Order Command',     desc: 'Accept, assign, escalate, and close orders with full audit trails and SLA tracking.' },
    { icon: Radio,    title: 'Inter-App Comms',   desc: 'Push messages to drivers, vendors, and customers directly from the dispatch console.' },
    { icon: Clock,    title: 'Mission Ledger',    desc: 'Full trip and delivery history with timestamps, outcomes, and driver performance scores.' },
];

export default function DispatchLandingPage() {
    return (
        <div className="min-h-screen bg-[#0a0f1e] text-white font-display flex flex-col">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-0 right-0 w-[600px] h-[600px] rounded-full bg-emerald-500/8 blur-3xl" />
                <div className="absolute bottom-0 -left-20 w-[500px] h-[500px] rounded-full bg-teal-500/8 blur-3xl" />
            </div>

            <header className="relative z-10 px-8 py-6 flex items-center justify-between border-b border-white/5">
                <div className="flex items-center gap-3">
                    <div className="size-9 bg-emerald-500 rounded-xl flex items-center justify-center">
                        <Zap className="size-5 text-white" />
                    </div>
                    <span className="text-lg font-black tracking-tight">EataLyft <span className="text-emerald-400">Dispatch</span></span>
                </div>
                <Link
                    href="/admin/dispatch/login"
                    className="px-5 py-2 rounded-xl bg-emerald-500 text-white text-sm font-bold hover:bg-emerald-400 transition-colors"
                >
                    Sign In
                </Link>
            </header>

            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-bold tracking-widest uppercase mb-8">
                    <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Operations Command
                </div>

                <h1 className="text-5xl md:text-7xl font-black tracking-tighter leading-none mb-6">
                    Control the
                    <span className="block bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent">
                        Entire Network
                    </span>
                </h1>

                <p className="text-lg text-white/50 max-w-xl mb-12 leading-relaxed">
                    The real-time nerve center of EataLyft operations. Track every driver, manage every order, and coordinate the entire city from one tactical console.
                </p>

                <div className="flex flex-col sm:flex-row gap-4">
                    <Link
                        href="/admin/dispatch/login"
                        className="flex items-center gap-2 px-8 py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-lg transition-all duration-300 hover:shadow-2xl hover:shadow-emerald-500/30 hover:-translate-y-0.5"
                    >
                        Enter Command <ArrowRight className="size-5" />
                    </Link>
                </div>
            </main>

            <section className="relative z-10 px-8 pb-20">
                <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {features.map(({ icon: Icon, title, desc }) => (
                        <div key={title} className="bg-white/3 border border-white/8 rounded-2xl p-6 hover:bg-white/6 transition-all duration-300 hover:-translate-y-1">
                            <div className="size-10 rounded-xl bg-emerald-500/15 flex items-center justify-center mb-4">
                                <Icon className="size-5 text-emerald-400" />
                            </div>
                            <h3 className="font-bold text-white mb-2">{title}</h3>
                            <p className="text-sm text-white/40 leading-relaxed">{desc}</p>
                        </div>
                    ))}
                </div>
            </section>
        </div>
    );
}
