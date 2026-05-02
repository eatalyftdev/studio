'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import Link from 'next/link';
import { Sparkles, ArrowRight } from 'lucide-react';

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
            <div className="flex h-screen w-full items-center justify-center bg-[#0f0a1e]">
                <LoadingSpinner />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0f0a1e] text-white font-display flex flex-col items-center justify-center px-6">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-40 -right-40 w-[600px] h-[600px] rounded-full bg-pink-500/10 blur-3xl" />
                <div className="absolute bottom-0 -left-20 w-[400px] h-[400px] rounded-full bg-fuchsia-600/8 blur-3xl" />
            </div>

            <div className="relative z-10 w-full max-w-md">
                <div className="flex justify-center mb-8">
                    <div className="size-16 bg-gradient-to-br from-pink-500 to-fuchsia-600 rounded-2xl flex items-center justify-center shadow-2xl shadow-pink-500/30">
                        <Sparkles className="size-8 text-white" />
                    </div>
                </div>

                <h1 className="text-3xl font-black text-center mb-2 tracking-tighter">Creator Sign In</h1>
                <p className="text-white/40 text-center mb-8 text-sm">
                    Sign in with your EataLyft account to access Creator Studio.
                </p>

                <div className="bg-white/3 border border-white/8 rounded-2xl p-8 flex flex-col gap-4">
                    <Link
                        href="/login"
                        className="flex items-center justify-center gap-3 w-full py-4 rounded-xl bg-gradient-to-r from-pink-500 to-fuchsia-600 text-white font-bold hover:opacity-90 transition-opacity"
                    >
                        Sign In with EataLyft <ArrowRight className="size-4" />
                    </Link>

                    <div className="text-center">
                        <span className="text-white/30 text-xs">Not a creator yet? </span>
                        <Link href="/signup/influencer" className="text-pink-400 text-xs font-semibold hover:text-pink-300 transition-colors">
                            Apply here
                        </Link>
                    </div>
                </div>

                <p className="text-center mt-6">
                    <Link href="/creators" className="text-white/30 text-xs hover:text-white/60 transition-colors">
                        ← Back to Creator Portal
                    </Link>
                </p>
            </div>
        </div>
    );
}
