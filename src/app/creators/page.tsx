'use client';

import Link from 'next/link';
import { TrendingUp, DollarSign, Star, Megaphone, ArrowRight, Sparkles } from 'lucide-react';

const features = [
    { icon: TrendingUp, title: 'Content Analytics',   desc: 'Track views, reach, engagement rates, and follower growth across every content piece you publish.' },
    { icon: DollarSign, title: 'Brand Deals',         desc: 'Accept, negotiate, and manage sponsorship campaigns with verified brands directly on the platform.' },
    { icon: Star,       title: 'Creator Rewards',     desc: 'Earn performance bonuses, milestone rewards, and exclusive perks based on your impact score.' },
    { icon: Megaphone,  title: 'Promo Tools',         desc: 'Get access to exclusive discount codes, referral links, and co-marketing assets to share with your audience.' },
];

export default function CreatorsLandingPage() {
    return (
        <div className="min-h-screen bg-[#0a0f1e] text-white font-display flex flex-col">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-40 -right-40 w-[700px] h-[700px] rounded-full bg-pink-500/10 blur-3xl" />
                <div className="absolute bottom-0 -left-20 w-[500px] h-[500px] rounded-full bg-fuchsia-600/8 blur-3xl" />
            </div>

            <header className="relative z-10 px-8 py-6 flex items-center justify-between border-b border-white/5">
                <div className="flex items-center gap-3">
                    <div className="size-9 bg-gradient-to-br from-pink-500 to-fuchsia-600 rounded-xl flex items-center justify-center">
                        <Sparkles className="size-5 text-white" />
                    </div>
                    <span className="text-lg font-black tracking-tight">EataLyft <span className="text-pink-400">Creators</span></span>
                </div>
                <Link
                    href="/creators/login"
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-600 text-white text-sm font-bold hover:opacity-90 transition-opacity"
                >
                    Sign In
                </Link>
            </header>

            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-pink-500/10 border border-pink-500/20 text-pink-300 text-xs font-bold tracking-widest uppercase mb-8">
                    <span className="size-1.5 rounded-full bg-pink-400 animate-pulse" />
                    Creator Studio
                </div>

                <h1 className="text-5xl md:text-7xl font-black tracking-tighter leading-none mb-6">
                    Turn Influence
                    <span className="block bg-gradient-to-r from-pink-400 via-fuchsia-400 to-purple-400 bg-clip-text text-transparent">
                        Into Income
                    </span>
                </h1>

                <p className="text-lg text-white/50 max-w-xl mb-12 leading-relaxed">
                    The monetization hub for EataLyft creators and influencers. Earn through brand deals, performance rewards, and affiliate promotions — all in one place.
                </p>

                <div className="flex flex-col sm:flex-row gap-4">
                    <Link
                        href="/creators/login"
                        className="flex items-center gap-2 px-8 py-4 rounded-2xl bg-gradient-to-r from-pink-500 to-fuchsia-600 hover:opacity-90 text-white font-bold text-lg transition-all duration-300 hover:shadow-2xl hover:shadow-pink-500/30 hover:-translate-y-0.5"
                    >
                        Enter Studio <ArrowRight className="size-5" />
                    </Link>
                    <Link
                        href="/signup/influencer"
                        className="flex items-center gap-2 px-8 py-4 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold text-lg transition-all duration-300"
                    >
                        Apply as Creator
                    </Link>
                </div>
            </main>

            <section className="relative z-10 px-8 pb-20">
                <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {features.map(({ icon: Icon, title, desc }) => (
                        <div key={title} className="bg-white/3 border border-white/8 rounded-2xl p-6 hover:bg-white/6 transition-all duration-300 hover:-translate-y-1">
                            <div className="size-10 rounded-xl bg-pink-500/15 flex items-center justify-center mb-4">
                                <Icon className="size-5 text-pink-400" />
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
