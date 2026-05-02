'use client';

import { BarChart3, TrendingUp, Eye, Users, Clock, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';

const COMING_SOON_FEATURES = [
    { icon: Eye,      title: 'Content Views',    desc: 'Track every view across all your content pieces in real time.' },
    { icon: Users,    title: 'Audience Reach',   desc: 'Visualize follower growth and demographic breakdowns.' },
    { icon: TrendingUp, title: 'Engagement Rate', desc: 'See how your audience interacts with your content over time.' },
    { icon: Clock,    title: 'Peak Times',       desc: 'Discover when your audience is most active for optimal posting.' },
];

export default function AnalyticsPage() {
    return (
        <div className="min-h-screen bg-[#070707] text-white pb-32 lg:pb-10">
            <header className="sticky top-0 z-30 bg-[#070707]/80 backdrop-blur-xl border-b border-white/[0.06] px-5 md:px-8 py-4">
                <p className="text-[10px] font-black text-fuchsia-400 uppercase tracking-[0.3em]">Creator Studio</p>
                <h1 className="text-xl font-black text-white mt-0.5">Analytics</h1>
            </header>
            <div className="max-w-4xl mx-auto px-5 md:px-8 py-12 flex flex-col items-center text-center gap-8">
                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                    className="relative">
                    <div className="size-24 rounded-3xl bg-gradient-to-br from-fuchsia-500/20 to-pink-600/20 border border-fuchsia-500/30 flex items-center justify-center mx-auto">
                        <BarChart3 size={38} className="text-fuchsia-400" />
                    </div>
                    <div className="absolute inset-0 rounded-3xl bg-fuchsia-500/10 blur-2xl pointer-events-none" />
                </motion.div>
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
                    className="space-y-2">
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-fuchsia-500/10 border border-fuchsia-500/20 mb-2">
                        <Sparkles size={12} className="text-fuchsia-400 animate-pulse" />
                        <span className="text-[10px] font-black text-fuchsia-300 uppercase tracking-widest">Launching Soon</span>
                    </div>
                    <h2 className="text-3xl font-black tracking-tight text-white">Creator Analytics</h2>
                    <p className="text-white/40 max-w-md mx-auto leading-relaxed">
                        Deep content performance metrics are coming. Connect your social platforms to unlock full reach and engagement analytics.
                    </p>
                </motion.div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl">
                    {COMING_SOON_FEATURES.map(({ icon: Icon, title, desc }, i) => (
                        <motion.div key={title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.07 }}
                            className="rounded-2xl bg-[#111] border border-white/[0.07] p-5 text-left">
                            <div className="size-9 rounded-xl bg-fuchsia-500/10 border border-fuchsia-500/20 flex items-center justify-center mb-3">
                                <Icon size={15} className="text-fuchsia-400" />
                            </div>
                            <p className="text-[13px] font-black text-white mb-1">{title}</p>
                            <p className="text-[11px] text-white/35 leading-relaxed">{desc}</p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </div>
    );
}
