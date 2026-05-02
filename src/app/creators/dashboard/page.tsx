'use client';

import React from 'react';
import { TrendingUp, DollarSign, Eye, Users, Star, ArrowUpRight, Sparkles } from 'lucide-react';
import { useUser } from '@/firebase';

const stats = [
    { label: 'Total Earnings',  value: '₣0',    sub: 'This month', icon: DollarSign, color: 'from-pink-500 to-fuchsia-600' },
    { label: 'Content Views',   value: '0',      sub: 'All time',   icon: Eye,         color: 'from-blue-500 to-cyan-500'    },
    { label: 'Followers Reach', value: '0',      sub: 'Platform',   icon: Users,       color: 'from-violet-500 to-purple-600' },
    { label: 'Impact Score',    value: '—',      sub: 'Calculating',icon: Star,        color: 'from-amber-400 to-orange-500'  },
];

const quickActions = [
    { label: 'View Analytics',  href: '/creators/analytics', icon: TrendingUp },
    { label: 'Browse Brand Deals', href: '/creators/collabs', icon: Sparkles },
    { label: 'Check Earnings',  href: '/creators/earnings', icon: DollarSign },
];

export default function CreatorsDashboardPage() {
    const { user } = useUser();
    const firstName = user?.displayName?.split(' ')[0] ?? 'Creator';

    return (
        <div className="min-h-screen bg-[#0f0a1e] text-white p-8 md:p-10">
            <div className="max-w-6xl mx-auto">
                <div className="mb-10">
                    <p className="text-pink-400 text-sm font-bold tracking-widest uppercase mb-1">Creator Studio</p>
                    <h1 className="text-4xl font-black tracking-tighter">Welcome back, {firstName} 👋</h1>
                    <p className="text-white/40 mt-2">Your creator dashboard. Track your impact and grow your income.</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 mb-10">
                    {stats.map(({ label, value, sub, icon: Icon, color }) => (
                        <div key={label} className="bg-white/3 border border-white/8 rounded-2xl p-6 hover:bg-white/5 transition-all duration-300 hover:-translate-y-0.5">
                            <div className={`size-10 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center mb-4 shadow-lg`}>
                                <Icon className="size-5 text-white" />
                            </div>
                            <p className="text-3xl font-black text-white mb-0.5">{value}</p>
                            <p className="text-sm font-semibold text-white/60">{label}</p>
                            <p className="text-xs text-white/30 mt-1">{sub}</p>
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">
                    <div className="lg:col-span-2 bg-white/3 border border-white/8 rounded-2xl p-8 flex flex-col items-center justify-center min-h-64 text-center">
                        <div className="size-16 rounded-2xl bg-gradient-to-br from-pink-500/20 to-fuchsia-600/20 flex items-center justify-center mb-4">
                            <TrendingUp className="size-8 text-pink-400" />
                        </div>
                        <h3 className="text-xl font-black mb-2">No Content Yet</h3>
                        <p className="text-white/40 text-sm max-w-xs">Start creating content linked to EataLyft services to unlock analytics and brand deal eligibility.</p>
                    </div>

                    <div className="bg-white/3 border border-white/8 rounded-2xl p-6 flex flex-col gap-3">
                        <h3 className="font-black text-white mb-2">Quick Actions</h3>
                        {quickActions.map(({ label, href, icon: Icon }) => (
                            <a
                                key={label}
                                href={href}
                                className="flex items-center justify-between px-4 py-3 rounded-xl bg-white/5 hover:bg-pink-500/10 border border-white/5 hover:border-pink-500/20 transition-all duration-300 group"
                            >
                                <div className="flex items-center gap-3">
                                    <Icon className="size-4 text-pink-400" />
                                    <span className="text-sm font-semibold text-white/80 group-hover:text-white">{label}</span>
                                </div>
                                <ArrowUpRight className="size-4 text-white/20 group-hover:text-pink-400 transition-colors" />
                            </a>
                        ))}
                    </div>
                </div>

                <div className="bg-gradient-to-r from-pink-500/10 to-fuchsia-600/10 border border-pink-500/20 rounded-2xl p-8">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        <div>
                            <h3 className="text-xl font-black mb-1">Complete Your Creator Profile</h3>
                            <p className="text-white/40 text-sm">Brands can only contact you once your profile is verified and complete.</p>
                        </div>
                        <a
                            href="/creators/profile"
                            className="shrink-0 flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-600 text-white font-bold text-sm hover:opacity-90 transition-opacity"
                        >
                            Set Up Profile <ArrowUpRight className="size-4" />
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
}
