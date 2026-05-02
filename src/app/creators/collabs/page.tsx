'use client';

import { Megaphone, DollarSign, HandshakeIcon, Trophy, Sparkles, Sun, Moon, ChevronRight, Star } from 'lucide-react';
import { motion } from 'framer-motion';
import { useCreatorTheme } from '@/components/creators/theme-context';
import { cn } from '@/lib/utils';

const FEATURES = [
    { icon: DollarSign,    title: 'Paid Sponsorships', desc: 'Connect with verified brands offering fixed-fee campaigns.' },
    { icon: Megaphone,     title: 'Brand Campaigns',   desc: 'Browse and apply for curated brand partnership opportunities.' },
    { icon: HandshakeIcon, title: 'Negotiations',      desc: 'Counter-offer, negotiate, and close deals directly in-platform.' },
    { icon: Trophy,        title: 'Performance Deals', desc: 'Earn commissions based on the traffic and sales you drive.' },
];

const BRANDS = ['EataFood', 'MomoPlus', 'CamTech', 'AfriStyle', 'DigitalCM', 'FoodiesCM'];

export default function CollabsPage() {
    const { isDark, toggleTheme } = useCreatorTheme();
    const bg   = isDark ? 'bg-[#070707]' : 'bg-[#f2f2f2]';
    const card = isDark ? 'bg-[#0f0f0f] border-white/[0.07]' : 'bg-white border-gray-200';
    const txt  = isDark ? 'text-white'   : 'text-gray-900';
    const sub  = isDark ? 'text-white/40': 'text-gray-400';
    const sub2 = isDark ? 'text-white/20': 'text-gray-300';
    return (
        <div className={cn('min-h-screen pb-28 lg:pb-10 transition-colors duration-300', bg, txt)}>
            <header className={cn('sticky top-0 z-30 backdrop-blur-xl border-b px-5 md:px-8 py-4 flex items-center justify-between',
                isDark ? 'bg-[#070707]/80 border-white/[0.06]' : 'bg-white/80 border-gray-200')}>
                <div>
                    <p className="text-[10px] font-black text-[#f20d0d] uppercase tracking-[0.3em]">Creators Hub</p>
                    <h1 className={cn('text-xl font-black mt-0.5', txt)}>Brand Deals</h1>
                </div>
                <button onClick={toggleTheme}
                    className={cn('size-9 rounded-xl flex items-center justify-center transition-colors',
                        isDark ? 'bg-white/5 hover:bg-white/10 text-white/40' : 'bg-gray-100 hover:bg-gray-200 text-gray-400')}>
                    {isDark ? <Sun size={15} /> : <Moon size={15} />}
                </button>
            </header>
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">

                {/* Hero */}
                <div className="flex flex-col items-center text-center gap-5">
                    <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="relative">
                        <div className="size-24 rounded-3xl bg-[#f20d0d]/10 border border-[#f20d0d]/20 flex items-center justify-center mx-auto">
                            <Megaphone size={38} className="text-[#f20d0d]" />
                        </div>
                        <div className="absolute inset-0 rounded-3xl bg-[#f20d0d]/10 blur-2xl pointer-events-none" />
                    </motion.div>
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="space-y-2">
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#f20d0d]/10 border border-[#f20d0d]/20">
                            <Sparkles size={12} className="text-[#f20d0d] animate-pulse" />
                            <span className="text-[10px] font-black text-[#f20d0d] uppercase tracking-widest">Launching Soon</span>
                        </div>
                        <h2 className={cn('text-3xl font-black tracking-tight', txt)}>Brand Deal Marketplace</h2>
                        <p className={cn('max-w-md mx-auto leading-relaxed', sub)}>
                            Connect directly with brands for sponsorships, campaigns, and performance commissions — all verified and secured in-platform.
                        </p>
                    </motion.div>
                </div>

                {/* Features */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

                {/* Brands preview */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
                    className={cn('rounded-3xl border p-6 text-center', card)}>
                    <div className="flex items-center justify-center gap-2 mb-4">
                        <Star size={12} className="text-amber-400 fill-amber-400" />
                        <p className={cn('text-[11px] font-black uppercase tracking-widest', sub)}>Brands Joining Soon</p>
                        <Star size={12} className="text-amber-400 fill-amber-400" />
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                        {BRANDS.map(brand => (
                            <span key={brand} className={cn('px-3 py-1.5 rounded-xl border text-[10px] font-black uppercase tracking-widest',
                                isDark ? 'bg-white/5 border-white/10 text-white/40' : 'bg-gray-100 border-gray-200 text-gray-400')}>
                                {brand}
                            </span>
                        ))}
                    </div>
                    <p className={cn('text-[10px] mt-4', sub2)}>Notify me when brand deals go live</p>
                    <button className="mt-3 px-6 py-2.5 rounded-xl bg-[#f20d0d] hover:bg-[#d40b0b] text-white text-[11px] font-black uppercase tracking-widest transition-all active:scale-95 shadow-md shadow-[#f20d0d]/20 flex items-center gap-2 mx-auto">
                        Get Notified <ChevronRight size={12} />
                    </button>
                </motion.div>
            </div>
        </div>
    );
}
