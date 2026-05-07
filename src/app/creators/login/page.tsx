'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';
import { Sparkles, ArrowRight, Shield } from 'lucide-react';
import { motion } from 'framer-motion';

export default function CreatorsLoginPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();

    useEffect(() => {
        if (!isUserLoading && user) {
            router.replace('/creators/dashboard');
        }
    }, [user, isUserLoading, router]);

    if (isUserLoading) {
        return (
            <div className="flex h-screen w-full items-center justify-center bg-[#070707]">
                <LoadingSpinner />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#070707] text-white font-display flex flex-col items-center justify-center px-6 relative overflow-hidden">

            {/* Ambient glow */}
            <div className="fixed inset-0 pointer-events-none">
                <div className="absolute -top-40 -right-40 w-[600px] h-[600px] rounded-full bg-fuchsia-600/10 blur-3xl" />
                <div className="absolute bottom-0 -left-20 w-[400px] h-[400px] rounded-full bg-pink-600/8 blur-3xl" />
            </div>

            <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
                className="relative z-10 w-full max-w-sm">

                {/* Logo */}
                <div className="flex justify-center mb-8">
                    <div className="size-16 bg-gradient-to-br from-fuchsia-500 to-pink-600 rounded-[1.5rem] flex items-center justify-center shadow-2xl shadow-fuchsia-500/30">
                        <Sparkles size={28} className="text-white" />
                    </div>
                </div>

                <div className="text-center mb-8">
                    <h1 className="text-3xl font-black tracking-tighter text-white mb-2">Creator Sign In</h1>
                    <p className="text-white/40 text-sm leading-relaxed">
                        Sign in with your EataLyft account to access Creator Studio.
                    </p>
                </div>

                {/* Card */}
                <div className="relative overflow-hidden bg-[#111] border border-white/[0.08] rounded-3xl p-7 space-y-4">
                    <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-fuchsia-500/50 to-transparent" />

                    <Link href="/login"
                        className="flex items-center justify-center gap-3 w-full py-4 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-pink-600 text-white font-black hover:opacity-90 transition-all active:scale-[0.98] shadow-xl shadow-fuchsia-500/20 touch-manipulation">
                        Sign In with EataLyft <ArrowRight size={16} />
                    </Link>

                    <div className="flex items-center gap-3">
                        <div className="flex-1 h-px bg-white/[0.06]" />
                        <span className="text-[10px] text-white/25 font-bold uppercase tracking-widest">or</span>
                        <div className="flex-1 h-px bg-white/[0.06]" />
                    </div>

                    <div className="text-center space-y-1">
                        <p className="text-white/30 text-xs">Not a creator yet?</p>
                        <Link href="/signup/influencer" className="text-fuchsia-400 text-sm font-black hover:text-fuchsia-300 transition-colors">
                            Apply to Creator Studio →
                        </Link>
                    </div>
                </div>

                {/* Security note */}
                <div className="flex items-center justify-center gap-2 mt-6 text-[10px] text-white/20 font-bold uppercase tracking-widest">
                    <Shield size={10} /> 256-bit encrypted · EataLyft AM-04
                </div>

                <div className="text-center mt-4">
                    <Link href="/creators" className="text-white/20 text-xs hover:text-white/50 transition-colors">
                        ← Back to Creator Portal
                    </Link>
                </div>
            </motion.div>
        </div>
    );
}
