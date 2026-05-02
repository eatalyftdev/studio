'use client';

import { apiClient } from '@/lib/api-client';
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useUser, useDoc, useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import { useRouter } from 'next/navigation';
import {
    doc, collection, query, orderBy, limit,
    addDoc, serverTimestamp, onSnapshot
} from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import {
    Bell, PlusCircle, Send, Download, Star,
    CheckCircle2, XCircle, Clock, ShieldCheck,
    Loader2, Eye, EyeOff, ChevronRight, X,
    CreditCard, ArrowUpRight, ArrowDownLeft,
    ReceiptText, Wallet, TrendingUp, Zap
} from 'lucide-react';
import Link from 'next/link';
import { format } from 'date-fns';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import Image from 'next/image';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { useUserNotifications } from '@/hooks/use-user-notifications';
import BottomNav from '@/components/bottom-nav';
import { redeemStarsAction } from '@/app/admin/admin-actions';
import { AnimatePresence, motion } from 'framer-motion';
import {
    ResponsiveContainer, AreaChart, Area, Tooltip as ReTooltip,
    XAxis
} from 'recharts';
import { Dialog, DialogContent } from '@/components/ui/dialog';

type Transaction = {
    id: string;
    userId: string;
    amount: number;
    type: 'payment' | 'credit' | 'debit' | 'redemption';
    status: 'pending' | 'completed' | 'failed';
    transactionDate: any;
    details?: string;
    serviceType?: string;
    method?: string;
};

type PaymentMethod = 'MTN' | 'ORANGE' | 'CARD';
type ModalState = 'idle' | 'open' | 'processing' | 'success' | 'error';

const QUICK_AMOUNTS = [1000, 5000, 10000, 25000, 50000, 100000];

function SpendingChart({ transactions }: { transactions: Transaction[] }) {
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
                    return format(td, 'yyyy-MM-dd') === format(d, 'yyyy-MM-dd') && t.type === 'payment';
                })
                .reduce((s, t) => s + Math.abs(t.amount), 0);
            return { day, spent };
        });
    }, [transactions]);

    const total = data.reduce((s, d) => s + d.spent, 0);

    return (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <div>
                    <p className="text-xs text-white/40 uppercase tracking-widest font-black">Spending Overview</p>
                    <p className="text-2xl font-black text-white mt-0.5">
                        XAF {total.toLocaleString()}
                    </p>
                    <p className="text-[10px] text-emerald-400 font-black flex items-center gap-1 mt-0.5">
                        <TrendingUp size={10} /> 7-day activity
                    </p>
                </div>
                <div className="px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-black text-white/50 uppercase tracking-widest">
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
                        <XAxis dataKey="day" tick={{ fill: 'rgba(255,255,255,0.3)', fontSize: 9, fontWeight: 900 }} axisLine={false} tickLine={false} />
                        <ReTooltip
                            contentStyle={{ background: 'rgba(20,0,0,0.9)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 12, padding: '6px 12px' }}
                            labelStyle={{ color: 'rgba(255,255,255,0.4)', fontSize: 9, fontWeight: 900 }}
                            itemStyle={{ color: '#ef4444', fontWeight: 900, fontSize: 12 }}
                            formatter={(v: number) => [`XAF ${v.toLocaleString()}`, '']}
                        />
                        <Area type="monotone" dataKey="spent" stroke="#ef4444" strokeWidth={2.5} fill="url(#spendGrad)" dot={{ fill: '#ef4444', r: 3, strokeWidth: 0 }} activeDot={{ r: 5, fill: '#ef4444', stroke: '#fff', strokeWidth: 2 }} />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}

const txIcon = (type: Transaction['type'], amount: number) => {
    if (type === 'credit') return <div className="size-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center"><ArrowDownLeft size={16} className="text-emerald-400" /></div>;
    if (type === 'redemption') return <div className="size-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center"><Star size={16} className="text-amber-400" /></div>;
    if (type === 'payment' || type === 'debit') return <div className="size-10 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center"><ArrowUpRight size={16} className="text-red-400" /></div>;
    return <div className="size-10 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center"><ReceiptText size={16} className="text-white/40" /></div>;
};

const txLabel = (t: Transaction) => {
    if (t.type === 'credit') return t.details || 'Added Money';
    if (t.type === 'payment' || t.type === 'debit') return t.details || t.serviceType || 'Payment';
    if (t.type === 'redemption') return 'Stars Redeemed';
    return t.details || 'Transaction';
};

const txSubLabel = (t: Transaction) => {
    if (t.method) return t.method;
    if (t.type === 'credit') return 'Mobile Money';
    if (t.type === 'payment') return t.serviceType || 'Mobile Transfer';
    return '';
};

const txAmount = (t: Transaction) => {
    const plus = t.type === 'credit';
    const xaf = `${plus ? '+' : '-'}XAF ${Math.abs(t.amount).toLocaleString()}`;
    return <span className={cn('text-sm font-black tabular-nums', plus ? 'text-emerald-400' : 'text-red-400')}>{xaf}</span>;
};

const StatusDot = ({ status }: { status: Transaction['status'] }) => {
    const map = { completed: 'bg-emerald-400', pending: 'bg-amber-400', failed: 'bg-red-400' };
    return (
        <span className="flex items-center gap-1 text-[9px] font-black uppercase text-white/30">
            <span className={cn('size-1.5 rounded-full', map[status] ?? map.pending)} />
            {status}
        </span>
    );
};

const METHODS: { id: PaymentMethod; label: string; sub: string; logo: string }[] = [
    { id: 'MTN', label: 'MTN Mobile Money', sub: 'Fast and secure payment', logo: '/logos/mtn.svg' },
    { id: 'ORANGE', label: 'Orange Money', sub: 'Fast and secure payment', logo: '/logos/orange.svg' },
    { id: 'CARD', label: 'Card Payment', sub: 'Visa, Mastercard', logo: '/logos/visa.svg' },
];

export default function WalletPage() {
    const { user, isUserLoading } = useUser();
    const router = useRouter();
    const firestore = useFirestore();
    const { toast } = useToast();
    const { activities } = useUserNotifications(user?.uid);
    const [lastReadTimestamp, setLastReadTimestamp] = useState<number>(0);
    const [balanceVisible, setBalanceVisible] = useState(true);

    // Modal / deposit state
    const [modalState, setModalState] = useState<ModalState>('idle');
    const [depositAmount, setDepositAmount] = useState<number>(0);
    const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>('MTN');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);
    const [successAmount, setSuccessAmount] = useState<number>(0);
    const [newBalance, setNewBalance] = useState<number>(0);
    const [processingProgress, setProcessingProgress] = useState(0);

    // Stars / redeem state
    const [isRedeeming, setIsRedeeming] = useState(false);
    const [showRedeem, setShowRedeem] = useState(false);
    const [starsToRedeem, setStarsToRedeem] = useState<number>(500);

    useEffect(() => {
        const stored = localStorage.getItem('user_last_read_notif') || '0';
        setLastReadTimestamp(parseInt(stored));
    }, []);

    useEffect(() => {
        if (user?.phoneNumber) setPhoneNumber(user.phoneNumber);
    }, [user]);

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
    const protocolFee = Math.ceil(depositAmount * 0.02);
    const totalCharged = depositAmount + protocolFee;

    // Fake progress animation during processing
    useEffect(() => {
        if (modalState !== 'processing') { setProcessingProgress(0); return; }
        let p = 0;
        const iv = setInterval(() => {
            p += Math.random() * 12;
            if (p >= 90) { setProcessingProgress(90); clearInterval(iv); }
            else setProcessingProgress(Math.min(p, 90));
        }, 400);
        return () => clearInterval(iv);
    }, [modalState]);

    const handleDeposit = useCallback(async () => {
        if (!user || !firestore || isProcessing || depositAmount < 100) return;
        if (selectedMethod !== 'CARD' && phoneNumber.replace(/\D/g, '').length < 9) {
            toast({ variant: 'destructive', title: 'Invalid phone number', description: 'Enter a valid 9-digit number.' });
            return;
        }
        setIsProcessing(true);
        setModalState('processing');
        try {
            const requestRef = await addDoc(collection(firestore, 'payment_requests'), {
                userId: user.uid,
                amount: depositAmount,
                type: 'TOPUP',
                status: 'PENDING',
                details: 'Wallet Top-Up',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            });

            const response = await apiClient('/api/payments/initiate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    paymentRequestId: requestRef.id,
                    phoneNumber: phoneNumber.replace(/\D/g, ''),
                    service: selectedMethod === 'CARD' ? 'MTN' : selectedMethod,
                }),
            });

            const result = await response.json();
            if (!response.ok) throw new Error((result as any).error || 'Payment failed');

            // Listen for completion
            const unsub = onSnapshot(requestRef, snap => {
                const d = snap.data();
                if (d?.status === 'SUCCESS') {
                    setProcessingProgress(100);
                    setTimeout(() => {
                        setSuccessAmount(depositAmount);
                        setNewBalance((balance ?? 0) + depositAmount);
                        setModalState('success');
                        setIsProcessing(false);
                    }, 600);
                    unsub();
                } else if (d?.status === 'FAILED') {
                    toast({ variant: 'destructive', title: 'Payment failed', description: d.failureReason });
                    setModalState('open');
                    setIsProcessing(false);
                    unsub();
                }
            });
        } catch (err) {
            toast({ variant: 'destructive', title: 'Error', description: (err as Error).message });
            setModalState('open');
            setIsProcessing(false);
        }
    }, [user, firestore, isProcessing, depositAmount, selectedMethod, phoneNumber, balance, toast]);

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
    const closeModal = () => { if (modalState === 'processing') return; setModalState('idle'); };

    if (isUserLoading || isWalletLoading) return <LoadingSpinner />;
    if (!user) return null;

    const displayName = user.displayName || user.email?.split('@')[0] || 'User';

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white font-display">
            {/* ─── HEADER ─── */}
            <header className="sticky top-0 z-40 px-5 pt-4 pb-3 flex items-center justify-between bg-[#0a0a0a]/80 backdrop-blur-xl border-b border-white/5">
                <div className="flex items-center gap-3">
                    <Avatar className="size-10 ring-2 ring-red-500/40 ring-offset-2 ring-offset-[#0a0a0a]">
                        <AvatarImage src={user.photoURL ?? undefined} />
                        <AvatarFallback className="bg-red-900/40 text-red-300 text-sm font-black">
                            {displayName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                    </Avatar>
                    <div>
                        <p className="text-[10px] text-white/30 font-black uppercase tracking-widest leading-none">Welcome back!</p>
                        <p className="text-sm font-black text-white leading-tight">Hello, {displayName.split(' ')[0]} 👋</p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <Button asChild variant="ghost" size="icon" className="relative size-10 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10">
                        <Link href="/notifications">
                            <Bell size={18} className="text-white/70" />
                            {hasUnread && <span className="absolute top-2 right-2 size-2 bg-red-500 rounded-full border-2 border-[#0a0a0a] animate-pulse" />}
                        </Link>
                    </Button>
                </div>
            </header>

            <main className="pb-28 max-w-lg mx-auto">
                {/* ─── BALANCE CARD ─── */}
                <section className="mx-4 mt-5 relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#1a0000] via-[#120000] to-[#0a0a0a] border border-red-900/30 p-6 shadow-2xl">
                    {/* Glow orb */}
                    <div className="absolute -top-16 -right-16 size-48 rounded-full bg-red-600/20 blur-3xl pointer-events-none" />
                    <div className="absolute -bottom-8 -left-8 size-32 rounded-full bg-red-800/10 blur-2xl pointer-events-none" />

                    <div className="relative z-10">
                        <div className="flex items-center justify-between mb-1">
                            <p className="text-[10px] font-black text-white/40 uppercase tracking-[0.3em]">Total Balance</p>
                            <button onClick={() => setBalanceVisible(v => !v)} className="text-white/30 hover:text-white/60 transition-colors touch-manipulation">
                                {balanceVisible ? <Eye size={14} /> : <EyeOff size={14} />}
                            </button>
                        </div>
                        <div className="mt-2 mb-1">
                            <AnimatePresence mode="wait">
                                {balanceVisible ? (
                                    <motion.h1
                                        key="balance"
                                        initial={{ opacity: 0, y: 4 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -4 }}
                                        className="text-4xl font-black tracking-tight text-white"
                                    >
                                        XAF {balance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                    </motion.h1>
                                ) : (
                                    <motion.h1
                                        key="hidden"
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0 }}
                                        className="text-4xl font-black tracking-tight text-white"
                                    >
                                        XAF ••••••
                                    </motion.h1>
                                )}
                            </AnimatePresence>
                            <p className="text-xs text-white/30 font-bold mt-0.5">
                                ≈ ${(balance * 0.00163).toFixed(2)}
                            </p>
                        </div>

                        <div className="mt-4 flex items-center gap-2">
                            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
                                <Wallet size={12} className="text-red-400" />
                                <span className="text-[10px] font-black text-white/60">My Wallet</span>
                                <ChevronRight size={10} className="text-white/30" />
                            </div>
                            <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                                <ShieldCheck size={10} className="text-emerald-400" />
                                <span className="text-[10px] font-black text-emerald-400">256-bit</span>
                            </div>
                        </div>
                    </div>
                </section>

                {/* ─── QUICK ACTIONS ─── */}
                <section className="mx-4 mt-5 grid grid-cols-4 gap-3">
                    {[
                        { label: 'Add Money', icon: PlusCircle, action: openModal, primary: false },
                        { label: 'Send', icon: Send, action: () => router.push('/profile/wallet/send'), primary: false },
                        { label: 'Receive', icon: Download, action: () => {}, primary: false },
                        { label: 'Redeem\nPoints', icon: Star, action: () => setShowRedeem(true), primary: false },
                    ].map(({ label, icon: Icon, action }) => (
                        <button
                            key={label}
                            onClick={action}
                            className="flex flex-col items-center gap-2 touch-manipulation group"
                        >
                            <div className="size-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center transition-all duration-200 group-hover:bg-red-500/10 group-hover:border-red-500/30 group-active:scale-95 shadow-lg">
                                <Icon size={20} className="text-red-400" />
                            </div>
                            <span className="text-[10px] font-black text-white/50 text-center leading-tight whitespace-pre-line">{label}</span>
                        </button>
                    ))}
                </section>

                {/* ─── EATAPOINTS CARD ─── */}
                <section className="mx-4 mt-5 relative overflow-hidden rounded-[1.5rem] bg-gradient-to-br from-amber-900/20 to-[#0f0a00] border border-amber-600/20 p-5">
                    <div className="absolute -top-8 -right-8 size-28 rounded-full bg-amber-500/10 blur-2xl" />
                    <div className="flex items-center justify-between relative z-10">
                        <div>
                            <div className="flex items-center gap-1.5 mb-1">
                                <Star size={12} className="text-amber-400 fill-amber-400" />
                                <span className="text-[10px] font-black text-amber-400 uppercase tracking-widest">EataPoints</span>
                            </div>
                            <p className="text-3xl font-black text-white">{stars.toLocaleString()}</p>
                            <p className="text-[10px] text-white/30 font-bold mt-0.5">100 points = XAF 1</p>
                        </div>
                        <div className="flex flex-col items-end gap-3">
                            <div className="flex -space-x-2">
                                {['🎁', '⭐', '🏆'].map((e, i) => (
                                    <div key={i} className="size-8 rounded-full bg-amber-900/40 border border-amber-600/20 flex items-center justify-center text-sm">
                                        {e}
                                    </div>
                                ))}
                            </div>
                            <button
                                onClick={() => setShowRedeem(true)}
                                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black uppercase tracking-widest transition-all active:scale-95 touch-manipulation shadow-lg shadow-red-900/40"
                            >
                                Redeem Now
                            </button>
                        </div>
                    </div>
                </section>

                {/* ─── SPENDING CHART ─── */}
                <section className="mx-4 mt-5 relative overflow-hidden rounded-[1.5rem] bg-[#111] border border-white/5 p-5">
                    <SpendingChart transactions={transactions} />
                </section>

                {/* ─── RECENT TRANSACTIONS ─── */}
                <section className="mx-4 mt-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <p className="text-xs font-black text-white/40 uppercase tracking-[0.3em]">Recent Transactions</p>
                        <Link href="/profile/history" className="flex items-center gap-1 text-[10px] font-black text-red-400 uppercase tracking-widest hover:text-red-300 transition-colors">
                            See All <ChevronRight size={10} />
                        </Link>
                    </div>

                    <div className="rounded-[1.5rem] bg-[#111] border border-white/5 divide-y divide-white/5 overflow-hidden">
                        {areTransactionsLoading ? (
                            <div className="p-8 flex justify-center">
                                <Loader2 className="animate-spin text-red-500 size-5" />
                            </div>
                        ) : transactions.length === 0 ? (
                            <div className="p-8 text-center">
                                <ReceiptText size={24} className="text-white/10 mx-auto mb-2" />
                                <p className="text-xs text-white/20 font-black uppercase tracking-widest">No transactions yet</p>
                            </div>
                        ) : (
                            transactions.slice(0, 8).map(t => (
                                <div key={t.id} className="flex items-center gap-3 px-4 py-3.5">
                                    {txIcon(t.type, t.amount)}
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-black text-white truncate">{txLabel(t)}</p>
                                        <p className="text-[10px] text-white/30 font-bold truncate">{txSubLabel(t)}</p>
                                        <p className="text-[9px] text-white/20 font-bold mt-0.5">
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
                <div className="mx-4 mt-5 flex items-center justify-center gap-2 text-[9px] font-black text-white/15 uppercase tracking-widest">
                    <ShieldCheck size={10} />
                    EataPay · 256-bit encrypted · AM-04
                </div>
            </main>

            {/* ─── BOTTOM NAV ─── */}
            <BottomNav />

            {/* ═══════════════════════════════════════════════════════
                ADD MONEY MODAL
            ═══════════════════════════════════════════════════════ */}
            <Dialog open={modalState !== 'idle'} onOpenChange={open => { if (!open) closeModal(); }}>
                <DialogContent className="p-0 gap-0 bg-transparent border-none shadow-none max-w-sm w-full mx-auto [&>button]:hidden">
                    <AnimatePresence mode="wait">

                        {/* ── FORM STATE ── */}
                        {modalState === 'open' && (
                            <motion.div
                                key="form"
                                initial={{ opacity: 0, y: 40, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: -20, scale: 0.96 }}
                                transition={{ type: 'spring', duration: 0.4 }}
                                className="relative bg-[#141414] border border-white/10 rounded-[2rem] overflow-hidden shadow-2xl"
                            >
                                {/* Top glow bar */}
                                <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-red-500/60 to-transparent" />

                                <div className="p-6 space-y-5">
                                    {/* Header */}
                                    <div className="flex items-center justify-between">
                                        <h2 className="text-lg font-black text-white">Add Money</h2>
                                        <button onClick={closeModal} className="size-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors touch-manipulation">
                                            <X size={14} className="text-white/50" />
                                        </button>
                                    </div>

                                    {/* Amount Input */}
                                    <div className="space-y-1.5">
                                        <p className="text-[10px] font-black text-white/30 uppercase tracking-widest">Enter Amount</p>
                                        <div className="flex items-center gap-3 bg-[#1c1c1c] rounded-2xl px-4 py-4 border border-white/10 focus-within:border-red-500/40 transition-colors">
                                            <span className="text-xl font-black text-white/60">XAF</span>
                                            <input
                                                type="number"
                                                min={0}
                                                value={depositAmount || ''}
                                                onChange={e => setDepositAmount(Math.max(0, Number(e.target.value)))}
                                                placeholder="0"
                                                className="flex-1 bg-transparent text-2xl font-black text-white placeholder:text-white/20 outline-none tabular-nums"
                                            />
                                            <span className="text-[10px] font-black text-white/20 bg-white/5 border border-white/10 px-2 py-1 rounded-lg">XAF</span>
                                        </div>
                                        <p className="text-[10px] text-white/25 font-bold px-1">
                                            Available Balance: XAF {balance.toLocaleString()}
                                        </p>
                                    </div>

                                    {/* Quick Amounts */}
                                    <div className="space-y-2">
                                        <p className="text-[10px] font-black text-white/30 uppercase tracking-widest">Quick Amounts</p>
                                        <div className="grid grid-cols-3 gap-2">
                                            {QUICK_AMOUNTS.map(a => (
                                                <button
                                                    key={a}
                                                    onClick={() => setDepositAmount(a)}
                                                    className={cn(
                                                        'py-2.5 rounded-xl text-xs font-black transition-all active:scale-95 touch-manipulation border',
                                                        depositAmount === a
                                                            ? 'bg-red-600 text-white border-red-600 shadow-lg shadow-red-900/40'
                                                            : 'bg-[#1c1c1c] text-white/50 border-white/10 hover:border-white/20'
                                                    )}
                                                >
                                                    {a.toLocaleString()}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Payment Method */}
                                    <div className="space-y-2">
                                        <p className="text-[10px] font-black text-white/30 uppercase tracking-widest">Select Payment Method</p>
                                        <div className="space-y-2">
                                            {METHODS.map(m => (
                                                <button
                                                    key={m.id}
                                                    onClick={() => setSelectedMethod(m.id)}
                                                    className={cn(
                                                        'w-full flex items-center gap-3 p-4 rounded-2xl border transition-all touch-manipulation',
                                                        selectedMethod === m.id
                                                            ? 'border-red-500/40 bg-red-500/5'
                                                            : 'border-white/8 bg-[#1c1c1c] hover:border-white/15'
                                                    )}
                                                >
                                                    <div className="size-9 rounded-xl bg-white/10 flex items-center justify-center overflow-hidden flex-shrink-0">
                                                        {m.id === 'CARD'
                                                            ? <CreditCard size={16} className="text-white/60" />
                                                            : <Image src={m.logo} alt={m.label} width={24} height={24} className="object-contain" />
                                                        }
                                                    </div>
                                                    <div className="flex-1 text-left">
                                                        <p className="text-sm font-black text-white">{m.label}</p>
                                                        <p className="text-[10px] text-white/30 font-bold">{m.sub}</p>
                                                    </div>
                                                    <div className={cn(
                                                        'size-5 rounded-full border-2 flex items-center justify-center transition-all',
                                                        selectedMethod === m.id ? 'border-red-500 bg-red-500' : 'border-white/20 bg-transparent'
                                                    )}>
                                                        {selectedMethod === m.id && <CheckCircle2 size={12} className="text-white" />}
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Phone number (if not card) */}
                                    {selectedMethod !== 'CARD' && (
                                        <div className="space-y-1.5">
                                            <p className="text-[10px] font-black text-white/30 uppercase tracking-widest">Mobile Money Number</p>
                                            <div className="flex items-center gap-3 bg-[#1c1c1c] rounded-2xl px-4 py-3.5 border border-white/10 focus-within:border-red-500/40 transition-colors">
                                                <span className="text-sm font-black text-white/30">🇨🇲 +237</span>
                                                <input
                                                    type="tel"
                                                    value={phoneNumber}
                                                    onChange={e => setPhoneNumber(e.target.value)}
                                                    placeholder="6XX XXX XXX"
                                                    className="flex-1 bg-transparent text-base font-black text-white placeholder:text-white/20 outline-none"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* Fee breakdown */}
                                    {depositAmount > 0 && (
                                        <div className="bg-[#1c1c1c] rounded-xl px-4 py-3 space-y-1.5 border border-white/5">
                                            <div className="flex justify-between text-[10px] font-black text-white/30 uppercase tracking-widest">
                                                <span>Amount</span><span>XAF {depositAmount.toLocaleString()}</span>
                                            </div>
                                            <div className="flex justify-between text-[10px] font-black text-red-400 uppercase tracking-widest">
                                                <span>Service fee (2%)</span><span>XAF {protocolFee.toLocaleString()}</span>
                                            </div>
                                            <div className="flex justify-between text-sm font-black text-white pt-1 border-t border-white/5">
                                                <span>Total charged</span><span>XAF {totalCharged.toLocaleString()}</span>
                                            </div>
                                        </div>
                                    )}

                                    {/* CTA */}
                                    <button
                                        onClick={handleDeposit}
                                        disabled={depositAmount < 100}
                                        className="w-full h-14 rounded-2xl bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation shadow-xl shadow-red-900/40 relative overflow-hidden group"
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                                        Confirm Deposit
                                    </button>

                                    {/* Security note */}
                                    <p className="flex items-center justify-center gap-1.5 text-[9px] font-black text-white/20 uppercase tracking-widest">
                                        <ShieldCheck size={10} /> Your payment is secured with 256-bit encryption
                                    </p>
                                </div>
                            </motion.div>
                        )}

                        {/* ── PROCESSING STATE ── */}
                        {modalState === 'processing' && (
                            <motion.div
                                key="processing"
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.95 }}
                                transition={{ duration: 0.3 }}
                                className="relative bg-[#141414] border border-white/10 rounded-[2rem] overflow-hidden shadow-2xl"
                            >
                                <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-red-500/60 to-transparent" />
                                <div className="p-8 flex flex-col items-center gap-6 text-center">
                                    <div className="relative">
                                        {/* Spinning ring */}
                                        <svg className="size-28 -rotate-90 animate-[spin_2s_linear_infinite]" viewBox="0 0 100 100">
                                            <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(239,68,68,0.1)" strokeWidth="6" />
                                            <circle
                                                cx="50" cy="50" r="42"
                                                fill="none"
                                                stroke="url(#ringGrad)"
                                                strokeWidth="6"
                                                strokeLinecap="round"
                                                strokeDasharray={`${processingProgress * 2.64} 264`}
                                                className="transition-all duration-300"
                                            />
                                            <defs>
                                                <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                                                    <stop offset="0%" stopColor="#ef4444" />
                                                    <stop offset="100%" stopColor="#dc2626" stopOpacity={0.5} />
                                                </linearGradient>
                                            </defs>
                                        </svg>
                                        <div className="absolute inset-0 flex items-center justify-center">
                                            <Send size={28} className="text-red-400" />
                                        </div>
                                    </div>

                                    <div>
                                        <h2 className="text-xl font-black text-white">Processing</h2>
                                        <p className="text-sm font-black text-white/40 mt-1">Processing your deposit</p>
                                        <p className="text-xs text-white/25 mt-1">Please wait while we confirm your payment...</p>
                                    </div>

                                    {/* Progress bar */}
                                    <div className="w-full space-y-1.5">
                                        <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                                            <motion.div
                                                className="h-full bg-gradient-to-r from-red-600 to-red-400 rounded-full"
                                                animate={{ width: `${processingProgress}%` }}
                                                transition={{ duration: 0.3 }}
                                            />
                                        </div>
                                        <p className="text-[10px] font-black text-white/25 text-right">{Math.round(processingProgress)}%</p>
                                    </div>

                                    <p className="text-[9px] font-black text-white/15 uppercase tracking-widest">
                                        Authorize on your handset — do not close this screen
                                    </p>
                                </div>
                            </motion.div>
                        )}

                        {/* ── SUCCESS STATE ── */}
                        {modalState === 'success' && (
                            <motion.div
                                key="success"
                                initial={{ opacity: 0, scale: 0.9 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ type: 'spring', duration: 0.5 }}
                                className="relative bg-[#141414] border border-white/10 rounded-[2rem] overflow-hidden shadow-2xl"
                            >
                                <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-emerald-500/60 to-transparent" />
                                <button onClick={closeModal} className="absolute top-4 right-4 size-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center touch-manipulation">
                                    <X size={14} className="text-white/50" />
                                </button>

                                <div className="p-8 flex flex-col items-center gap-6 text-center">
                                    {/* Pulsing green ring */}
                                    <div className="relative">
                                        <div className="size-28 rounded-full bg-emerald-500/10 border-2 border-emerald-500/30 flex items-center justify-center">
                                            <div className="size-20 rounded-full bg-emerald-500/20 border-2 border-emerald-500/50 flex items-center justify-center">
                                                <CheckCircle2 size={36} className="text-emerald-400" />
                                            </div>
                                        </div>
                                        {/* Glow */}
                                        <div className="absolute inset-0 rounded-full bg-emerald-500/10 blur-xl animate-pulse" />
                                    </div>

                                    <div>
                                        <h2 className="text-2xl font-black text-white">Success</h2>
                                        <p className="text-sm font-black text-emerald-400 mt-1">Deposit Successful!</p>
                                        <p className="text-xs text-white/30 mt-1">You have successfully added</p>
                                        <p className="text-3xl font-black text-emerald-400 mt-2">
                                            XAF {successAmount.toLocaleString()}
                                        </p>
                                    </div>

                                    <div className="w-full bg-[#1c1c1c] rounded-2xl p-4 space-y-1 border border-white/5">
                                        <p className="text-[10px] font-black text-white/30 uppercase tracking-widest">New Balance</p>
                                        <p className="text-2xl font-black text-white">XAF {newBalance.toLocaleString()}</p>
                                    </div>

                                    <button
                                        onClick={closeModal}
                                        className="w-full h-14 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation shadow-xl shadow-red-900/40"
                                    >
                                        Back to Wallet
                                    </button>
                                </div>
                            </motion.div>
                        )}

                    </AnimatePresence>
                </DialogContent>
            </Dialog>

            {/* ═══════════════════════════════════════════════════════
                REDEEM STARS MODAL
            ═══════════════════════════════════════════════════════ */}
            <Dialog open={showRedeem} onOpenChange={open => { if (!open) setShowRedeem(false); }}>
                <DialogContent className="p-0 gap-0 bg-transparent border-none shadow-none max-w-sm w-full mx-auto [&>button]:hidden">
                    <motion.div
                        initial={{ opacity: 0, y: 30 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="relative bg-[#141414] border border-amber-600/20 rounded-[2rem] overflow-hidden shadow-2xl"
                    >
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
                                <input
                                    type="number"
                                    value={starsToRedeem || ''}
                                    min={100}
                                    step={100}
                                    onChange={e => setStarsToRedeem(Math.max(0, parseInt(e.target.value) || 0))}
                                    className="w-full bg-[#1c1c1c] border border-white/10 rounded-2xl px-4 py-4 text-2xl font-black text-white text-center outline-none focus:border-amber-500/40 transition-colors"
                                />
                                <div className="grid grid-cols-4 gap-2">
                                    {[100, 500, 1000, 2000].map(v => (
                                        <button
                                            key={v}
                                            onClick={() => setStarsToRedeem(v)}
                                            className={cn(
                                                'py-2 rounded-xl text-[10px] font-black border transition-all active:scale-95 touch-manipulation',
                                                starsToRedeem === v ? 'bg-amber-500 text-white border-amber-500' : 'bg-[#1c1c1c] text-white/40 border-white/10'
                                            )}
                                        >{v}</button>
                                    ))}
                                </div>
                            </div>

                            <div className="flex justify-between items-center px-1">
                                <span className="text-[10px] font-black text-white/30 uppercase tracking-widest">Est. Credit</span>
                                <span className="text-xl font-black text-amber-400">≈ XAF {Math.floor(starsToRedeem / 100).toLocaleString()}</span>
                            </div>

                            <button
                                onClick={handleRedeemStars}
                                disabled={isRedeeming || starsToRedeem < 100 || starsToRedeem > stars}
                                className="w-full h-14 rounded-2xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-sm uppercase tracking-widest transition-all active:scale-[0.98] touch-manipulation shadow-lg shadow-amber-900/40 flex items-center justify-center gap-2"
                            >
                                {isRedeeming ? <Loader2 className="animate-spin size-5" /> : <Star size={16} className="fill-white" />}
                                {isRedeeming ? 'Redeeming...' : `Redeem ${starsToRedeem.toLocaleString()} Stars`}
                            </button>
                        </div>
                    </motion.div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
