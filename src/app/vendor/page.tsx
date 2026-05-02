'use client';

import Link from 'next/link';
import { Utensils, ShieldCheck, BarChart3, Zap, ArrowRight, Store } from 'lucide-react';

const features = [
    { icon: Store,       title: 'Menu Management',     desc: 'Build your digital storefront, add items, set pricing, and manage availability in real time.' },
    { icon: BarChart3,   title: 'Revenue Analytics',   desc: 'Track daily GMV, order trends, peak hours, and customer loyalty metrics from one dashboard.' },
    { icon: Zap,         title: 'Live Order Stream',   desc: 'Receive, confirm, and track orders the moment they are placed with real-time WebSocket sync.' },
    { icon: ShieldCheck, title: 'Compliance Ready',    desc: 'Built-in hygiene ratings, KYC verification, and document vault for regulatory compliance.' },
];

export default function VendorLandingPage() {
    return (
        <div className="min-h-screen bg-[#0a0f1e] text-white font-display flex flex-col">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-40 -right-40 w-[600px] h-[600px] rounded-full bg-orange-500/10 blur-3xl" />
                <div className="absolute top-1/2 -left-40 w-[500px] h-[500px] rounded-full bg-primary/8 blur-3xl" />
            </div>

            <header className="relative z-10 px-8 py-6 flex items-center justify-between border-b border-white/5">
                <div className="flex items-center gap-3">
                    <div className="size-9 bg-orange-500 rounded-xl flex items-center justify-center">
                        <Utensils className="size-5 text-white" />
                    </div>
                    <span className="text-lg font-black tracking-tight">EataLyft <span className="text-orange-400">Vendor</span></span>
                </div>
                <Link
                    href="/vendor/login"
                    className="px-5 py-2 rounded-xl bg-orange-500 text-white text-sm font-bold hover:bg-orange-400 transition-colors"
                >
                    Sign In
                </Link>
            </header>

            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-300 text-xs font-bold tracking-widest uppercase mb-8">
                    <span className="size-1.5 rounded-full bg-orange-400 animate-pulse" />
                    Vendor Portal
                </div>

                <h1 className="text-5xl md:text-7xl font-black tracking-tighter leading-none mb-6">
                    Grow Your
                    <span className="block bg-gradient-to-r from-orange-400 to-yellow-300 bg-clip-text text-transparent">
                        Food Business
                    </span>
                </h1>

                <p className="text-lg text-white/50 max-w-xl mb-12 leading-relaxed">
                    The complete command center for Cameroonian food vendors. Manage orders, track revenue, and reach thousands of hungry customers across the platform.
                </p>

                <div className="flex flex-col sm:flex-row gap-4">
                    <Link
                        href="/vendor/login"
                        className="flex items-center gap-2 px-8 py-4 rounded-2xl bg-orange-500 hover:bg-orange-400 text-white font-bold text-lg transition-all duration-300 hover:shadow-2xl hover:shadow-orange-500/30 hover:-translate-y-0.5"
                    >
                        Access Dashboard <ArrowRight className="size-5" />
                    </Link>
                    <Link
                        href="/signup/vendor"
                        className="flex items-center gap-2 px-8 py-4 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold text-lg transition-all duration-300"
                    >
                        Request Access
                    </Link>
                </div>
            </main>

            <section className="relative z-10 px-8 pb-20">
                <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {features.map(({ icon: Icon, title, desc }) => (
                        <div key={title} className="bg-white/3 border border-white/8 rounded-2xl p-6 hover:bg-white/6 transition-all duration-300 hover:-translate-y-1">
                            <div className="size-10 rounded-xl bg-orange-500/15 flex items-center justify-center mb-4">
                                <Icon className="size-5 text-orange-400" />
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
