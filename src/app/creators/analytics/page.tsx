'use client';

import { BarChart3, TrendingUp, Eye, Users, Clock, Sparkles, Sun, Moon } from 'lucide-react';
import { motion } from 'framer-motion';
import { useCreatorTheme } from '@/components/creators/theme-context';
import { cn } from '@/lib/utils';

const FEATURES = [
    { icon: Eye,        title: 'Content Views',   desc: 'Track every view across all your content pieces in real time.' },
    { icon: Users,      title: 'Audience Reach',  desc: 'Visualize follower growth and demographic breakdowns.' },
    { icon: TrendingUp, title: 'Engagement Rate', desc: 'See how your audience interacts with your content over time.' },
    { icon: Clock,      title: 'Peak Times',      desc: 'Discover when your audience is most active for optimal posting.' },
];

export default function AnalyticsPage() {
    const { isDark, toggleTheme } = useCreatorTheme();
    const bg   = isDark ? 'bg-[#070707]' : 'bg-[#f2f2f2]';
    const card = isDark ? 'bg-[#0f0f0f] border-white/[0.07]' : 'bg-white border-gray-200';
    const txt  = isDark ? 'text-white'   : 'text-gray-900';
    const sub  = isDark ? 'text-white/40': 'text-gray-400';
    return (
        <div className={cn('min-h-screen pb-28 lg:pb-10 transition-colors duration-300', bg, txt)}>
            <header className={cn('sticky top-0 z-30 backdrop-blur-xl border-b px-5 md:px-8 py-4 flex items-center justify-between',
                isDark ? 'bg-[#070707]/80 border-white/[0.06]' : 'bg-white/80 border-gray-200')}>
                <div>
                    <p className="text-[10px] font-black text-[#f20d0d] uppercase tracking-[0.3em]">Creators Hub</p>
                    <h1 className={cn('text-xl font-black mt-0.5', txt)}>Analytics</h1>
                </div>
                <button onClick={toggleTheme}
                    className={cn('size-9 rounded-xl flex items-center justify-center transition-colors',
                        isDark ? 'bg-white/5 hover:bg-white/10 text-white/40' : 'bg-gray-100 hover:bg-gray-200 text-gray-400')}>
                    {isDark ? <Sun size={15} /> : <Moon size={15} />}
                </button>
            </header>
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col items-center text-center gap-8">
                <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="relative">
                    <div className="size-24 rounded-3xl bg-[#f20d0d]/10 border border-[#f20d0d]/20 flex items-center justify-center mx-auto">
                        <BarChart3 size={38} className="text-[#f20d0d]" />
                    </div>
                    <div className="absolute inset-0 rounded-3xl bg-[#f20d0d]/10 blur-2xl pointer-events-none" />
                </motion.div>
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="space-y-2">
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#f20d0d]/10 border border-[#f20d0d]/20 mb-2">
                        <Sparkles size={12} className="text-[#f20d0d] animate-pulse" />
                        <span className="text-[10px] font-black text-[#f20d0d] uppercase tracking-widest">Launching Soon</span>
                    </div>
                    <h2 className={cn('text-3xl font-black tracking-tight', txt)}>Creator Analytics</h2>
                    <p className={cn('max-w-md mx-auto leading-relaxed', sub)}>
                        Deep content performance metrics are coming. Connect your social platforms to unlock full reach and engagement analytics.
                    </p>
                </motion.div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full max-w-2xl">
                    {FEATURES.map(({ icon: Icon, title, desc }, i) => (
                        <motion.div key={title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.07 }}
                            className={cn('rounded-2xl border p-5 text-left', card)}>
                            <div className="size-9 rounded-xl bg-[#f20d0d]/10 border border-[#f20d0d]/20 flex items-center justify-center mb-3">
                                <Icon size={15} className="text-[#f20d0d]" />
                            </div>
                            <p className={cn('text-[13px] font-black mb-1', txt)}>{title}</p>
                            <p className={cn('text-[11px] leading-relaxed', sub)}>{desc}</p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </div>
    );
}
