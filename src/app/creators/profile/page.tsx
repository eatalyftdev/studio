'use client';
import { Sparkles } from 'lucide-react';
export default function CreatorsPage() {
    return (
        <div className="min-h-screen bg-[#0f0a1e] text-white flex flex-col items-center justify-center gap-4 p-8">
            <div className="size-16 rounded-2xl bg-gradient-to-br from-pink-500/20 to-fuchsia-600/20 flex items-center justify-center">
                <Sparkles className="size-8 text-pink-400" />
            </div>
            <h1 className="text-2xl font-black tracking-tighter">Creator Profile</h1>
            <p className="text-white/40 text-sm">This feature is launching soon.</p>
        </div>
    );
}
