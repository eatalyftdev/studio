'use client';

import Link from 'next/link';
import { Building2, Car, Users, Globe, ArrowRight, Zap } from 'lucide-react';

const features = [
    { icon: Car,       title: 'Fleet Registry',     desc: 'Register, verify, and track every vehicle in your agency network with full lifecycle management.' },
    { icon: Users,     title: 'Sub-Agent Network',  desc: 'Onboard and manage sub-agents, assign territories, and monitor performance in real time.' },
    { icon: Building2, title: 'Multi-Hub Ops',      desc: 'Operate across multiple stations and hubs simultaneously with centralized command and control.' },
    { icon: Globe,     title: 'Regional Intelligence', desc: 'Geo-analytics, trip heatmaps, and market insights across every city you operate in.' },
];

export default function AgencyLandingPage() {
    return (
        <div className="min-h-screen bg-[#0a0f1e] text-white font-display flex flex-col">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-40 -left-40 w-[700px] h-[700px] rounded-full bg-blue-600/8 blur-3xl" />
                <div className="absolute bottom-0 right-0 w-[500px] h-[500px] rounded-full bg-primary/10 blur-3xl" />
            </div>

            <header className="relative z-10 px-8 py-6 flex items-center justify-between border-b border-white/5">
                <div className="flex items-center gap-3">
                    <div className="size-9 bg-blue-600 rounded-xl flex items-center justify-center">
                        <Zap className="size-5 text-white" />
                    </div>
                    <span className="text-lg font-black tracking-tight">EataLyft <span className="text-blue-400">Agency</span></span>
                </div>
                <Link
                    href="/signup/agency/login"
                    className="px-5 py-2 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-500 transition-colors"
                >
                    Sign In
                </Link>
            </header>

            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-600/10 border border-blue-500/20 text-blue-300 text-xs font-bold tracking-widest uppercase mb-8">
                    <span className="size-1.5 rounded-full bg-blue-400 animate-pulse" />
                    Agency Command Portal
                </div>

                <h1 className="text-5xl md:text-7xl font-black tracking-tighter leading-none mb-6">
                    Run Your
                    <span className="block bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
                        Transport Empire
                    </span>
                </h1>

                <p className="text-lg text-white/50 max-w-xl mb-12 leading-relaxed">
                    The enterprise command center for EataLyft transport agencies. Manage fleets, sub-agents, stations, and territories — all from one powerful platform.
                </p>

                <div className="flex flex-col sm:flex-row gap-4">
                    <Link
                        href="/signup/agency/login"
                        className="flex items-center gap-2 px-8 py-4 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-lg transition-all duration-300 hover:shadow-2xl hover:shadow-blue-600/30 hover:-translate-y-0.5"
                    >
                        Access Portal <ArrowRight className="size-5" />
                    </Link>
                    <Link
                        href="/signup/agency"
                        className="flex items-center gap-2 px-8 py-4 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold text-lg transition-all duration-300"
                    >
                        Register Agency
                    </Link>
                </div>
            </main>

            <section className="relative z-10 px-8 pb-20">
                <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {features.map(({ icon: Icon, title, desc }) => (
                        <div key={title} className="bg-white/3 border border-white/8 rounded-2xl p-6 hover:bg-white/6 transition-all duration-300 hover:-translate-y-1">
                            <div className="size-10 rounded-xl bg-blue-600/15 flex items-center justify-center mb-4">
                                <Icon className="size-5 text-blue-400" />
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
