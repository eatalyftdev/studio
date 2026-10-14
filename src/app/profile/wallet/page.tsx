'use client';

import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import {
    doc, collection, query, orderBy, limit,
    addDoc, serverTimestamp
} from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import {
    Bell, PlusCircle, Send, Download, Star,
    ShieldCheck,
    Loader2, Eye, EyeOff, ChevronRight, X,
    ArrowUpRight, ArrowDownLeft,
    ReceiptText, Wallet, TrendingUp, Zap,
    Sun, Moon,
} from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import BottomNav from '@/components/bottom-nav';
import { redeemStarsAction } from '@/app/admin/admin-actions';
import { AnimatePresence, motion } from 'framer-motion';
import { SlideToConfirmButton } from '@/components/shadcn-space/button/button-28';
import {
    ResponsiveContainer, AreaChart, Area, Tooltip as ReTooltip, XAxis
} from 'recharts';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { PaymentSheet } from '@/components/payments/PaymentSheet';

/* ─────────────────────────────────────────────────────────────────────────────
   TYPES & CONSTANTS
───────────────────────────────────────────────────────────────────────────── */

type Transaction = {
    id: string;
    userId: string;
    amount: number;
    type: 'payment' | 'credit' | 'debit' | 'redemption';
    status: 'pending' | 'processing' | 'completed' | 'success' | 'failed';
    transactionDate: any;
    details?: string;
    serviceType?: string;
    method?: string;
};

type ModalState = 'idle' | 'open';
type WalletTheme = 'dark' | 'light';

const QUICK_AMOUNTS = [1000, 5000, 10000, 25000, 50000, 100000];

/* ─────────────────────────────────────────────────────────────────────────────
   SPENDING CHART
───────────────────────────────────────────────────────────────────────────── */

function SpendingChart({ transactions, theme }: { transactions: Transaction[]; theme: WalletTheme }) {
    const data = useMemo(() => {
        const now = new Date();
        return Array.from({ length: 7 }, (_, i) => {
            const d = new Date(now);
            d.setDate(d.getDate() - (6 - i));
            const day = format(d, 'EEE');
            const spent = transactions
                .filter(t => {
                    if (!t.transactionDate?.toDate) return false;
                    const td = t.transactionDate.toDate();
                    return (
                        format(td, 'yyyy-MM-dd') === format(d, 'yyyy-MM-dd') &&
                        (t.type === 'payment' || t.type === 'debit') &&
                        (t.status === 'success' || t.status === 'completed')
                    );
                })
                .reduce((s, t) => s + Math.abs(t.amount), 0);
            return { day, spent };
        });
    }, [transactions]);

    const total = data.reduce((s, d) => s + d.spent, 0);
    const isDark = theme === 'dark';
    const tickColor = isDark ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.3)';
    const tooltipBg = isDark ? 'rgba(20,0,0,0.95)' : 'rgba(255,255,255,0.98)';
    const tooltipBorder = isDark ? 'rgba(239,68,68,0.3)' : 'rgba(239,68,68,0.2)';
    const tooltipLabel = isDark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)';

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <div>
                    <p className={cn('text-xs font-black uppercase tracking-widest', isDark ? 'text-white/40' : 'text-black/40')}>Spending Overview</p>
                    <p className={cn('text-2xl font-black mt-0.5', isDark ? 'text-white' : 'text-gray-900')}>
                        XAF {total.toLocaleString()}
                    </p>
                    <p className="text-[10px] text-emerald-500 font-black flex items-center gap-1 mt-0.5">
                        <TrendingUp size={10} /> 7-day activity
                    </p>
                </div>
                <div className={cn('px-3 py-1.5 rounded-full border text-[10px] font-black uppercase tracking-widest', isDark ? 'bg-white/5 border-white/10 text-white/50' : 'bg-black/5 border-black/10 text-black/50')}>
                    7 Days
                </div>
            </div>
            <div className="h-24">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data} margin={{ top: 5, right: 0, left: 0, bottom: 0 }}>
                        <defs>
                            <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#ef4444" stopOpacity={0.4} />
                                <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <XAxis dataKey="day" tick={{ fill: tickColor, fontSize: 9, fontWeight: 900 }} axisLine={false} tickLine={false} />
                        <ReTooltip
                            contentStyle={{ background: tooltipBg, border: `1px solid ${tooltipBorder}`, borderRadius: 12, padding: '6px 12px' }}
                            labelStyle={{ color: tooltipLabel, fontSize: 9, fontWeight: 900 }}
                            itemStyle={{ color: '#ef4444', fontWeight: 900, fontSize: 12 }}
                            formatter={(v: number) => [`XAF ${v.toLocaleString()}`, '']}
                        />
                        <Area type="monotone" dataKey="spent" stroke="#ef4444" strokeWidth={2.5} fill="url(#spendGrad)"
                            dot={{ fill: '#ef4444', r: 3, strokeWidth: 0 }}
                            activeDot={{ r: 5, fill: '#ef4444', stroke: '#fff', strokeWidth: 2 }} />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}

/* ─────────────────────────────────────────────────────────────────────────────
   TRANSACTION ROW HELPERS
───────────────────────────────────────────────────────────────────────────── */

const txIcon = (type: Transaction['type']) => {
    if (type === 'credit') return <div className="size-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center"><ArrowDownLeft size={16} className="text-emerald-500" /></div>;
    if (type === 'redemption') return <div className="size-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center"><Star size={16} className="text-amber-500" /></div>;
    return <div className="size-10 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center"><ArrowUpRight size={16} className="text-red-500" /></div>;
};

const txLabel = (t: Transaction) => {
    if (t.type === 'credit') return t.details || 'Added Money';
    if (t.type === 'payment' || t.type === 'debit') return t.details || t.serviceType || 'Payment';
    if (t.type === 'redemption') return 'Stars Redeemed';
    return t.details || 'Transaction';
};

const txSubLabel = (t: Transaction) => t.method || (t.type === 'credit' ? 'Mobile Money' : t.serviceType || 'Mobile Transfer');

const txAmount = (t: Transaction) => {
    const plus = t.type === 'credit';
    return (
        <span className={cn('text-sm font-black tabular-nums', plus ? 'text-emerald-500' : 'text-red-500')}>
            {plus ? '+' : '-'}XAF {Math.abs(t.amount).toLocaleString()}
        </span>
    );
};

const STATUS_DOT: Record<string, string> = {
    success: 'bg-emerald-400', completed: 'bg-emerald-400',
    pending: 'bg-amber-400', processing: 'bg-amber-400',
    failed: 'bg-red-400',
};

const StatusDot = ({ status }: { status: string }) => (
    <span className="flex items-center gap-1 text-[9px] font-black uppercase text-gray-400">
        <span className={cn('size-1.5 rounded-full', STATUS_DOT[status] ?? 'bg-gray-400')} />
        {status}
    </span>
);

/* ─────────────────────────────────────────────────────────────────────────────
   MAIN PAGE
───────────────────────────────────────────────────────────────────────────── */

export default function WalletPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { activities } = useUserNotifications(user?.uid);
    const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);
    const [balanceVisible, setBalanceVisible] = useState(true);
    const [walletTheme, setWalletTheme] = useState<WalletTheme>('dark');

    // Top-up state: amount picker here, method/phone/processing in PaymentSheet
    const [modalState, setModalState] = useState<ModalState>('idle');
    const [depositAmount, setDepositAmount] = useState<number>(0);
    const [creating, setCreating] = useState(false);
    const [sheetOpen, setSheetOpen] = useState(false);
    const [sheetRequestId, setSheetRequestId] = useState<string | null>(null);

    // Stars / redeem state
    const [isRedeeming, setIsRedeeming] = useState(false);
    const [showRedeem, setShowRedeem] = useState(false);
    const [starsToRedeem, setStarsToRedeem] = useState<number>(500);

    useEffect(() => {
        const stored = localStorage.getItem('user_last_read_notif') || '0';
        setLastReadTimestamp(parseInt(stored));
        const theme = (localStorage.getItem('wallet_theme') as WalletTheme) || 'dark';
        setWalletTheme(theme);
    }, []);

    const toggleTheme = useCallback(() => {
        setWalletTheme(prev => {
            const next: WalletTheme = prev === 'dark' ? 'light' : 'dark';
            localStorage.setItem('wallet_theme', next);
            return next;
        });
    }, []);

    const hasUnread = useMemo(() => activities.some(a => a.timestamp.getTime() > lastReadTimestamp), [activities, lastReadTimestamp]);

    const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);
    const transactionsQuery = useMemoFirebase(() => (firestore && user)
        ? query(collection(firestore, 'users', user.uid, 'transactions'), orderBy('transactionDate', 'desc'), limit(20))
        : null, [firestore, user]);

    const { data: walletData, isLoading: isWalletLoading } = useDoc<any>(walletRef);
    const { data: transactionsRaw, isLoading: areTransactionsLoading } = useCollection<Transaction>(transactionsQuery);
    const transactions = transactionsRaw ?? [];

    const balance = walletData?.balance ?? 0;
    const stars = walletData?.stars ?? walletData?.points ?? 0;

    /**
     * Top-up handoff: the amount picker collects the amount, then the shared
     * PaymentSheet owns method → details → processing → result (server-quoted
     * fee, polling, timeout-as-pending, resume). Money-moving logic unchanged:
     * manifest first, then the initiate API inside the sheet.
     */
    const handleTopUpContinue = useCallback(async () => {
        if (!user || !firestore || creating || depositAmount < 100) return;
        setCreating(true);
        try {
            const requestRef = await addDoc(collection(firestore, 'payment_requests'), {
                userId: user.uid,
                amount: Math.floor(depositAmount),
                type: 'TOPUP',
                status: 'PENDING',
                details: 'Wallet Top-Up',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            });
            setSheetRequestId(requestRef.id);
            setModalState('idle');
            setSheetOpen(true);
        } catch {
            toast({ variant: 'destructive', title: 'Top-up failed to start', description: 'Please try again.' });
        } finally {
            setCreating(false);
        }
    }, [user, firestore, creating, depositAmount, toast]);

    const handleRedeemStars = async () => {
        if (!user) return;
        setIsRedeeming(true);
        const res = await redeemStarsAction(user.uid, starsToRedeem);
        if (res.success) {
            toast({ title: 'Stars redeemed!', description: `XAF ${(res as any).creditAmount?.toLocaleString()} added to wallet.` });
        } else {
            toast({ variant: 'destructive', title: 'Redemption failed', description: (res as any).error });
        }
        setIsRedeeming(false);
        setShowRedeem(false);
    };

    const openModal = () => { setModalState('open'); setDepositAmount(0); };
    const closeModal = () => {
        setModalState('idle');
    };

    if (isUserLoading || isWalletLoading) return <LoadingSpinner />;
    if (!user) return null;

    const isDark = walletTheme === 'dark';
    const displayName = user.displayName || user.email?.split('@')[0] || 'User';

    // Theme-driven CSS classes
    const bg = isDark ? 'bg-[#0a0a0a]' : 'bg-gray-50';
    const headerBg = isDark ? 'bg-[#0a0a0a]/80' : 'bg-white/80';
    const headerBorder = isDark ? 'border-white/5' : 'border-black/5';
    const textPrimary = isDark ? 'text-white' : 'text-gray-900';
    const textMuted = isDark ? 'text-white/40' : 'text-gray-400';
    const cardBg = isDark ? 'bg-[#111] border-white/5' : 'bg-white border-gray-100';
    const actionBtnBg = isDark ? 'bg-white/5 border-white/10 hover:bg-red-500/10 hover:border-red-500/30' : 'bg-gray-100 border-gray-200 hover:bg-red-50 hover:border-red-200';
    const subtextColor = isDark ? 'text-white/50' : 'text-gray-500';
    const chartBg = isDark ? 'bg-[#111] border-white/5' : 'bg-white border-gray-100';

    return (
        <div className={cn('min-h-screen font-display transition-colors duration-300', bg, textPrimary)}>

            {/* ─── HEADER ─── */}
            <header className={cn('sticky top-0 z-40 px-5 pt-4 pb-3 flex items-center justify-between backdrop-blur-xl border-b', headerBg, headerBorder)}>
                <div className="flex items-center gap-3">
                    <Avatar className="size-10 ring-2 ring-red-500/40 ring-offset-2" style={{ '--tw-ring-offset-color': isDark ? '#0a0a0a' : '#f9fafb' } as any}>
                        <AvatarImage src={user.photoURL ?? undefined} />
                        <AvatarFallback className={cn('text-sm font-black', isDark ? 'bg-red-900/40 text-red-300' : 'bg-red-100 text-red-600')}>
                            {displayName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                    </Avatar>
                    <div>
                        <p className={cn('text-[10px] font-black uppercase tracking-widest leading-none', textMuted)}>Welcome back!</p>
                        <p className={cn('text-sm font-black leading-tight', textPrimary)}>Hello, {displayName.split(' ')[0]} 👋</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    {/* Theme toggle */}
                    <button
                        onClick={toggleTheme}
                        className={cn('size-10 rounded-2xl border flex items-center justify-center transition-all touch-manipulation', isDark ? 'bg-white/5 border-white/10 hover:bg-white/10' : 'bg-gray-100 border-gray-200 hover:bg-gray-200')}
                        title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                    >
                        {isDark ? <Sun size={15} className="text-amber-400" /> : <Moon size={15} className="text-slate-500" />}
                    </button>
                    <Button asChild variant="ghost" size="icon" className={cn('relative size-10 rounded-2xl border', isDark ? 'bg-white/5 border-white/10 hover:bg-white/10' : 'bg-gray-100 border-gray-200 hover:bg-gray-200')}>
                        <Link href="/user/notifications">
                            <Bell size={18} className={isDark ? 'text-white/70' : 'text-gray-600'} />
                            {hasUnread && <span className="absolute top-2 right-2 size-2 bg-red-500 rounded-full border-2 border-transparent animate-pulse" />}
                        </Link>
                    </Button>
                </div>
            </header>

            <main className="pb-28 max-w-lg mx-auto">

                {/* ─── BALANCE CARD ─── */}
                <section className={cn('mx-4 mt-5 relative overflow-hidden rounded-[2rem] p-6 shadow-2xl border', isDark
                    ? 'bg-gradient-to-br from-[#1a0000] via-[#120000] to-[#0a0a0a] border-red-900/30'
                    : 'bg-gradient-to-br from-red-600 to-red-800 border-red-700/30')}>
                    <div className="absolute -top-16 -right-16 size-48 rounded-full bg-red-600/20 blur-3xl pointer-events-none" />
                    <div className="absolute -bottom-8 -left-8 size-32 rounded-full bg-red-800/10 blur-2xl pointer-events-none" />

                    <div className="relative z-10">
                        <div className="flex items-center justify-between mb-1">
                            <p className="text-[10px] font-black text-white/50 uppercase tracking-[0.3em]">Total Balance</p>
                            <button onClick={() => setBalanceVisible(v => !v)} className="text-white/40 hover:text-white/80 transition-colors touch-manipulation">
                                {balanceVisible ? <Eye size={14} /> : <EyeOff size={14} />}
                            </button>
                        </div>
                        <AnimatePresence mode="wait">
                            <motion.h1
                                key={balanceVisible ? 'shown' : 'hidden'}
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -4 }}
                                className="text-4xl font-black tracking-tight text-white mt-2 mb-1"
                            >
                                {balanceVisible
                                    ? `XAF ${balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                                    : 'XAF ••••••'}
                            </motion.h1>
                        </AnimatePresence>
                        <p className="text-xs text-white/40 font-bold">≈ ${(balance * 0.00163).toFixed(2)}</p>

                        <div className="mt-4 flex items-center gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/20">
                                <Wallet size={12} className="text-white/70" />
                                <span className="text-[10px] font-black text-white/70">My Wallet</span>
                                <ChevronRight size={10} className="text-white/40" />
                            </div>
                            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/30">
                                <ShieldCheck size={10} className="text-emerald-300" />
                                <span className="text-[10px] font-black text-emerald-300">256-bit</span>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ─── QUICK ACTIONS ─── */}
                <section className="mx-4 mt-5 grid grid-cols-4 gap-3">
                    {[
                        { label: 'Add Money', icon: PlusCircle, action: openModal },
                        { label: 'Send', icon: Send, action: () => router.push('/profile/wallet/send') },
                        { label: 'Receive', icon: Download, action: () => {} },
                        { label: 'Redeem\nPoints', icon: Star, action: () => setShowRedeem(true) },
                    ].map(({ label, icon: Icon, action }) => (
                        <button key={label} onClick={action} className="flex flex-col items-center gap-2 touch-manipulation group">
                            <div className={cn('size-14 rounded-2xl border flex items-center justify-center transition-all duration-200 group-active:scale-95 shadow-sm', actionBtnBg)}>
                                <Icon size={20} className="text-red-500" />
                            </div>
                            <span className={cn('text-[10px] font-black text-center leading-tight whitespace-pre-line', subtextColor)}>{label}</span>
                        </button>
                    ))}
                </section>

                {/* ─── EATAPOINTS ─── */}
                <section className={cn('mx-4 mt-5 relative overflow-hidden rounded-[1.5rem] border p-5', isDark ? 'bg-gradient-to-br from-amber-900/20 to-[#0f0a00] border-amber-600/20' : 'bg-amber-50 border-amber-200')}>
                    <div className="absolute -top-8 -right-8 size-28 rounded-full bg-amber-500/10 blur-2xl pointer-events-none" />
                    <div className="flex items-center justify-between relative z-10">
                        <div>
                            <div className="flex items-center gap-1.5 mb-1">
                                <Star size={12} className="text-amber-400 fill-amber-400" />
                                <span className="text-[10px] font-black text-amber-500 uppercase tracking-widest">EataPoints</span>
                            </div>
                            <p className={cn('text-3xl font-black', textPrimary)}>{stars.toLocaleString()}</p>
                            <p className={cn('text-[10px] font-bold mt-0.5', textMuted)}>100 points = XAF 1</p>
                        </div>
                        <div className="flex flex-col items-end gap-3">
                            <div className="flex -space-x-2">
                                {['🎁', '⭐', '🏆'].map((e, i) => (
                                    <div key={i} className={cn('size-8 rounded-full border flex items-center justify-center text-sm', isDark ? 'bg-amber-900/40 border-amber-600/20' : 'bg-amber-100 border-amber-200')}>{e}</div>
                                ))}
                            </div>
                            <button onClick={() => setShowRedeem(true)} className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase tracking-widest transition-all active:scale-95 touch-manipulation shadow-lg shadow-red-900/20">
                                Redeem Now
                            </button>
                        </div>
                    </div>
                </section>

                {/* ─── SPENDING CHART ─── */}
                <section className={cn('mx-4 mt-5 relative overflow-hidden rounded-[1.5rem] border p-5', chartBg)}>
                    <SpendingChart transactions={transactions} theme={walletTheme} />
                </section>

                {/* ─── RECENT TRANSACTIONS ─── */}
                <section className="mx-4 mt-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <p className={cn('text-xs font-black uppercase tracking-[0.3em]', textMuted)}>Recent Transactions</p>
                        <Link href="/profile/history" className="flex items-center gap-1 text-[10px] font-black text-red-500 uppercase tracking-widest hover:text-red-600 transition-colors">
                            See All <ChevronRight size={10} />
                        </Link>
                    </div>

                    <div className={cn('rounded-[1.5rem] border divide-y overflow-hidden', isDark ? 'bg-[#111] border-white/5 divide-white/5' : 'bg-white border-gray-100 divide-gray-50')}>
                        {areTransactionsLoading ? (
                            <div className="p-8 flex justify-center"><Loader2 className="animate-spin text-red-500 size-5" /></div>
                        ) : transactions.length === 0 ? (
                            <div className="p-8 text-center">
                                <ReceiptText size={24} className={cn('mx-auto mb-2', textMuted)} />
                                <p className={cn('text-xs font-black uppercase tracking-widest', textMuted)}>No transactions yet</p>
                            </div>
                        ) : (
                            transactions.slice(0, 8).map(t => (
                                <div key={t.id} className={cn('flex items-center gap-3 px-4 py-3.5 transition-colors', isDark ? 'hover:bg-white/3' : 'hover:bg-gray-50')}>
                                    {txIcon(t.type)}
                                    <div className="flex-1 min-w-0">
                                        <p className={cn('text-sm font-black truncate', textPrimary)}>{txLabel(t)}</p>
                                        <p className={cn('text-[10px] font-bold truncate', textMuted)}>{txSubLabel(t)}</p>
                                        <p className={cn('text-[9px] font-bold mt-0.5', textMuted)}>
                                            {t.transactionDate?.toDate ? format(t.transactionDate.toDate(), 'MMM d, hh:mm aa') : ''}
                                        </p>
                                    </div>
                                    <div className="flex flex-col items-end gap-1">
                                        {txAmount(t)}
                                        <StatusDot status={t.status} />
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </section>

                {/* Security footer */}
                <div className={cn('mx-4 mt-5 flex items-center justify-center gap-2 text-[9px] font-black uppercase tracking-widest', textMuted, 'opacity-40')}>
                    <ShieldCheck size={10} /> EataPay · 256-bit encrypted · AM-04
                </div>
            </main>

            <BottomNav />

            {/* ═══════════════════════════════════════════════════════════════
                ADD MONEY MODAL
            ═══════════════════════════════════════════════════════════════ */}
            <Dialog open={modalState !== 'idle'} onOpenChange={open => { if (!open) closeModal(); }}>
                <DialogContent className="p-0 gap-0 bg-transparent border-none shadow-none max-w-sm w-full mx-auto [&>button]:hidden">
                    <AnimatePresence mode="wait">

                        {/* ── FORM ── */}
                        {modalState === 'open' && (
                            <motion.div key="form"
                                initial={{ opacity: 0, y: 40, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -20, scale: 0.96 }}
                                transition={{ type: 'spring', duration: 0.4 }}
                                className="relative bg-[#141414] border border-white/10 rounded-[2rem] overflow-hidden shadow-2xl"
                            >
                                <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-red-500/60 to-transparent" />
                                <div className="p-6 space-y-5">
                                    <div className="flex items-center justify-between">
                                        <h2 className="text-lg font-black text-white">Add Money</h2>
                                        <button onClick={closeModal} className="size-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors touch-manipulation">
                                            <X size={14} className="text-white/50" />
                                        </button>
                                    </div>

                                    {/* Amount input */}
                                    <div className="space-y-1.5">
                                        <p className="text-[10px] font-black text-white/30 uppercase tracking-widest">Enter Amount</p>
                                        <div className="flex items-center gap-3 bg-[#1c1c1c] rounded-2xl px-4 py-4 border border-white/10 focus-within:border-red-500/40 transition-colors">
                                            <span className="text-xl font-black text-white/60">XAF</span>
                                            <input
                                                type="number" min={0}
                                                value={depositAmount || ''}
                                                onChange={e => setDepositAmount(Math.max(0, Number(e.target.value)))}
                                                placeholder="0"
                                                className="flex-1 bg-transparent text-2xl font-black text-white placeholder:text-white/20 outline-none tabular-nums"
                                            />
                                        </div>
                                        <p className="text-[10px] text-white/25 font-bold px-1">Available: XAF {balance.toLocaleString()}</p>
                                    </div>

                                    {/* Quick amounts */}
                                    <div className="space-y-2">
                                        <p className="text-[10px] font-black text-white/30 uppercase tracking-widest">Quick Amounts</p>
                                        <div className="grid grid-cols-3 gap-2">
                                            {QUICK_AMOUNTS.map(a => (
                                                <button key={a} onClick={() => setDepositAmount(a)}
                                                    className={cn('py-2.5 rounded-xl text-xs font-black transition-all active:scale-95 touch-manipulation border',
                                                        depositAmount === a ? 'bg-red-600 text-white border-red-600 shadow-lg shadow-red-900/30' : 'bg-[#1c1c1c] text-white/50 border-white/10 hover:border-white/20'
                                                    )}>{a.toLocaleString()}</button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Method, phone, fee and processing now live in
                                        the shared PaymentSheet (server-quoted fee,
                                        polling, pending/resume). */}
                                    <p className="rounded-2xl border border-white/5 bg-[#1c1c1c] px-4 py-3 text-[10px] font-bold uppercase tracking-widest text-white/40">
                                        Wallet · MTN · Orange · Card — fee quoted on the next screen
                                    </p>

                                    {/* CTA */}
                                    <SlideToConfirmButton
                                        label={depositAmount >= 100 ? `Slide to top up XAF ${Math.floor(depositAmount).toLocaleString()}` : 'Enter at least XAF 100'}
                                        confirmedLabel="Opening secure payment…"
                                        onConfirm={handleTopUpContinue}
                                        autoResetDelay={0}
                                        disabled={depositAmount < 100 || creating}
                                        className="h-14 max-w-none border-white/10 bg-[#1c1c1c] text-white"
                                    />

                                    <p className="flex items-center justify-center gap-1.5 text-[9px] font-black text-white/20 uppercase tracking-widest">
                                        <ShieldCheck size={10} /> Secured with 256-bit encryption
                                    </p>
                                </div>
                            </motion.div>
                        )}


                    </AnimatePresence>
                </DialogContent>
            </Dialog>

            {/* ═══════════════════════════════════════════════════════════════
                REDEEM STARS MODAL
            ═══════════════════════════════════════════════════════════════ */}
            <Dialog open={showRedeem} onOpenChange={open => { if (!open) setShowRedeem(false); }}>
                <DialogContent className="p-0 gap-0 bg-transparent border-none shadow-none max-w-sm w-full mx-auto [&>button]:hidden">
                    <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
                        className="relative bg-[#141414] border border-amber-600/20 rounded-[2rem] overflow-hidden shadow-2xl">
                        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-amber-500/60 to-transparent" />
                        <button onClick={() => setShowRedeem(false)} className="absolute top-4 right-4 size-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center touch-manipulation">
                            <X size={14} className="text-white/50" />
                        </button>
                        <div className="p-6 space-y-5">
                            <div className="flex items-center gap-3">
                                <div className="size-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                                    <Star size={18} className="text-amber-400 fill-amber-400" />
                                </div>
                                <div>
                                    <h2 className="text-lg font-black text-white">Redeem Stars</h2>
                                    <p className="text-[10px] text-white/30 font-bold">100 stars = XAF 1</p>
                                </div>
                            </div>

                            <div className="flex items-center justify-between p-4 rounded-2xl bg-amber-500/5 border border-amber-500/10">
                                <div>
                                    <p className="text-[10px] font-black text-white/30 uppercase tracking-widest">Your Balance</p>
                                    <p className="text-2xl font-black text-amber-400">{stars.toLocaleString()} ⭐</p>
                                </div>
                                <Zap size={24} className="text-amber-500/30" />
                            </div>

                            <div className="space-y-2">
                                <p className="text-[10px] font-black text-white/30 uppercase tracking-widest">Stars to Redeem</p>
                                <input type="number" value={starsToRedeem || ''} min={100} step={100}
                                    onChange={e => setStarsToRedeem(Math.max(0, parseInt(e.target.value) || 0))}
                                    className="w-full bg-[#1c1c1c] border border-white/10 rounded-2xl px-4 py-4 text-2xl font-black text-white text-center outline-none focus:border-amber-500/40 transition-colors" />
                                <div className="grid grid-cols-4 gap-2">
                                    {[100, 500, 1000, 2000].map(v => (
                                        <button key={v} onClick={() => setStarsToRedeem(v)}
                                            className={cn('py-2 rounded-xl text-[10px] font-black border transition-all active:scale-95 touch-manipulation',
                                                starsToRedeem === v ? 'bg-amber-500 text-white border-amber-500' : 'bg-[#1c1c1c] text-white/40 border-white/10'
                                            )}>{v}</button>
                                    ))}
                                </div>
                            </div>

                            <div className="flex justify-between items-center px-1">
                                <span className="text-[10px] font-black text-white/30 uppercase tracking-widest">Est. Credit</span>
                                <span className="text-xl font-black text-amber-400">≈ XAF {Math.floor(starsToRedeem / 100).toLocaleString()}</span>
                            </div>

                            <button onClick={handleRedeemStars}
                                disabled={isRedeeming || starsToRedeem < 100 || starsToRedeem > stars}
                                className="w-full h-14 rounded-2xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation shadow-lg shadow-amber-900/30 flex items-center justify-center gap-2">
                                {isRedeeming ? <Loader2 className="animate-spin size-5" /> : <Star size={16} className="fill-white" />}
                                {isRedeeming ? 'Redeeming...' : `Redeem ${starsToRedeem.toLocaleString()} Stars`}
                            </button>
                        </div>
                    </motion.div>
                </DialogContent>
            </Dialog>

            {/* Top-ups run through the shared PaymentSheet (server-quoted
                fee, polling, pending/resume). Balance refreshes live via
                the Firestore wallet hook. */}
            {sheetRequestId && (
                <PaymentSheet
                    open={sheetOpen}
                    onOpenChange={setSheetOpen}
                    amount={Math.floor(depositAmount)}
                    paymentRequestId={sheetRequestId}
                    walletBalance={Math.floor(balance)}
                    onSuccess={() => toast({ title: 'Top-up successful', description: 'Your balance will update shortly.' })}
                />
            )}
        </div>
    );
}
