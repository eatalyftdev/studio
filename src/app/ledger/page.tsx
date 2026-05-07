'use client';

import Link from 'next/link';
import { BarChart2, DollarSign, FileText, ShieldCheck, ArrowRight, BookOpen } from 'lucide-react';

const features = [
    { icon: DollarSign,  title: 'Transaction Engine', desc: 'Monitor every payment, payout, and fee across all service lines with real-time settlement data.' },
    { icon: BarChart2,   title: 'GMV Dashboard',      desc: 'Gross merchandise value, net revenue, and margin breakdowns by service, region, and period.' },
    { icon: FileText,    title: 'Report Generator',   desc: 'Export reconciliation reports, tax statements, and audit-ready financials in one click.' },
    { icon: ShieldCheck, title: 'Compliance Vault',   desc: 'Store and retrieve financial records with tamper-evident logs meeting OHADA standards.' },
];

export default function LedgerLandingPage() {
    return (
        <div className="min-h-screen bg-[#0a0f1e] text-white font-display flex flex-col">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <div className="absolute -top-20 left-1/4 w-[600px] h-[600px] rounded-full bg-violet-600/8 blur-3xl" />
                <div className="absolute bottom-0 right-1/4 w-[400px] h-[400px] rounded-full bg-purple-500/8 blur-3xl" />
            </div>

            <header className="relative z-10 px-8 py-6 flex items-center justify-between border-b border-white/5">
                <div className="flex items-center gap-3">
                    <div className="size-9 bg-violet-600 rounded-xl flex items-center justify-center">
                        <BookOpen className="size-5 text-white" />
                    </div>
                    <span className="text-lg font-black tracking-tight">EataLyft <span className="text-violet-400">Ledger</span></span>
                </div>
                <Link
                    href="/ledger/dashboard"
                    className="px-5 py-2 rounded-xl bg-violet-600 text-white text-sm font-bold hover:bg-violet-500 transition-colors"
                >
                    Sign In
                </Link>
            </header>

            <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-20 text-center">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-violet-600/10 border border-violet-500/20 text-violet-300 text-xs font-bold tracking-widest uppercase mb-8">
                    <span className="size-1.5 rounded-full bg-violet-400 animate-pulse" />
                    Financial Control Center
                </div>

                <h1 className="text-5xl md:text-7xl font-black tracking-tighter leading-none mb-6">
                    Full Financial
                    <span className="block bg-gradient-to-r from-violet-400 to-purple-300 bg-clip-text text-transparent">
                        Transparency
                    </span>
                </h1>

                <p className="text-lg text-white/50 max-w-xl mb-12 leading-relaxed">
                    The accounting command center for EataLyft. Track every franc, reconcile every transaction, and close the books with confidence.
                </p>

                <div className="flex flex-col sm:flex-row gap-4">
                    <Link
                        href="/ledger/dashboard"
                        className="flex items-center gap-2 px-8 py-4 rounded-2xl bg-violet-600 hover:bg-violet-500 text-white font-bold text-lg transition-all duration-300 hover:shadow-2xl hover:shadow-violet-600/30 hover:-translate-y-0.5"
                    >
                        Open Ledger <ArrowRight className="size-5" />
                    </Link>
                </div>
            </main>

            <section className="relative z-10 px-8 pb-20">
                <div className="max-w-5xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {features.map(({ icon: Icon, title, desc }) => (
                        <div key={title} className="bg-white/3 border border-white/8 rounded-2xl p-6 hover:bg-white/6 transition-all duration-300 hover:-translate-y-1">
                            <div className="size-10 rounded-xl bg-violet-600/15 flex items-center justify-center mb-4">
                                <Icon className="size-5 text-violet-400" />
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
