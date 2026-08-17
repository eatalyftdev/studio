'use client';

/**
 * @fileOverview Universal Mission Settlement Gateway — split-screen redesign.
 * All payment behavior is unchanged: manifest listener, client validation,
 * MeSomb dispatch via initiateRailwayPayment, webhook finalization via
 * onSnapshot, and PaymentError surfacing.
 */

import { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useUser, useFirestore } from '@/firebase';
import { doc, onSnapshot, serverTimestamp, collection, addDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import {
  ArrowRight,
  Bus,
  Car,
  Check,
  Package,
  Route,
  ShieldCheck,
  Smartphone,
  UtensilsCrossed,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { initiateRailwayPayment, PaymentError, PAYMENT_ERROR_MESSAGES } from '@/lib/payment';
import { validateSettleForm } from '@/lib/payment-validation';

const spring = { type: 'spring', stiffness: 100, damping: 20 } as const;

const MISSION_ICONS: Record<string, typeof Car> = {
  ride: Car,
  food: UtensilsCrossed,
  parcel: Package,
  bus: Bus,
};

const STATUS_STEPS = [
  { key: 'manifest', label: 'Manifest verified' },
  { key: 'ussd', label: 'USSD handshake' },
  { key: 'settled', label: 'Settlement confirmed' },
] as const;

function SettleContent() {
  const params = useParams();
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const missionType = params.type as string;
  const missionId = params.id as string;

  const [missionData, setMissionData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [momoNumber, setMomoNumber] = useState('');
  const [momoService, setMomoService] = useState<'MTN' | 'ORANGE'>('MTN');
  const [paymentStatus, setPaymentStatus] = useState<'idle' | 'waiting_ussd' | 'success'>('idle');
  const [momoError, setMomoError] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!firestore || !missionId || !missionType) return;

    const collectionName = missionType === 'food' ? 'food_orders' : (missionType === 'ride' ? 'rides' : 'parcels');
    const unsub = onSnapshot(doc(firestore, collectionName, missionId), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setMissionData(data);
        if (data.paymentStatus === 'paid') setPaymentStatus('success');
        setIsLoading(false);
      } else {
        setIsLoading(false);
        toast({ variant: 'destructive', title: 'Manifest Not Found' });
      }
    });

    return () => unsub();
  }, [firestore, missionId, missionType, toast]);

  useEffect(() => {
    if (user?.phoneNumber && !momoNumber) setMomoNumber(user.phoneNumber);
  }, [user, momoNumber]);

  const handleSettle = async () => {
    if (!user || !firestore || !missionData) return;

    // ── Client-side validation ──
    const amount = Number(missionData.fare || missionData.price || missionData.totalAmount || 0);
    const validation = validateSettleForm({ momoNumber, amount });
    if (!validation.valid) {
      setMomoError(validation.errors.momoNumber ?? validation.summary ?? 'Please check your details.');
      return;
    }
    setMomoError('');
    setFormError('');

    setIsProcessing(true);
    setPaymentStatus('waiting_ussd');

    try {
      const requestRef = await addDoc(collection(firestore, 'payment_requests'), {
        userId: user.uid,
        amount,
        type: 'SETTLEMENT',
        status: 'PENDING',
        details: `${missionType.toUpperCase()} Mission Settlement`,
        missionMetadata: { type: missionType, id: missionId },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await initiateRailwayPayment({
        paymentRequestId: requestRef.id,
        userId: user.uid,
        amount,
        phoneNumber: momoNumber,
        service: momoService,
        serviceType: missionType,
        missionId,
      });

      const unsub = onSnapshot(requestRef, (snap) => {
        const state = snap.data();
        if (state?.status === 'SUCCESS') {
          setPaymentStatus('success');
          toast({ title: 'Settlement Synchronized', description: 'Mission has been fully authorized.' });
          unsub();
        } else if (state?.status === 'FAILED') {
          setPaymentStatus('idle');
          setIsProcessing(false);
          toast({ variant: 'destructive', title: 'Settlement Failed', description: state.failureReason || 'Gateway rejected the prompt.' });
          unsub();
        }
      });

    } catch (e: any) {
      // Surface the structured reason inline AND via toast (PaymentError carries
      // .reason + .userMessage — never map e?.code here).
      const msg = e instanceof PaymentError
        ? e.userMessage
        : PAYMENT_ERROR_MESSAGES.NETWORK_ERROR;
      setFormError(msg);
      toast({ variant: 'destructive', title: 'Payment failed', description: msg });
      setPaymentStatus('idle');
      setIsProcessing(false);
    }
  };

  const amount = Number(missionData?.fare || missionData?.price || missionData?.totalAmount || 0);
  const MissionIcon = MISSION_ICONS[missionType] ?? Package;

  if (isLoading || isUserLoading) {
    return (
      <div className="grid min-h-[100dvh] lg:grid-cols-12">
        {/* Left rail skeleton */}
        <div className="hidden border-r border-[var(--st-line)] p-12 lg:col-span-7 lg:block">
          <div className="skeleton h-4 w-32" />
          <div className="skeleton mt-24 h-12 w-72" />
          <div className="skeleton mt-6 h-4 w-48" />
          <div className="skeleton mt-16 h-4 w-64" />
          <div className="skeleton mt-3 h-4 w-56" />
          <div className="skeleton mt-3 h-4 w-60" />
        </div>
        {/* Form skeleton */}
        <div className="flex items-center justify-center p-8 lg:col-span-5">
          <div className="w-full max-w-md space-y-6">
            <div className="skeleton h-10 w-1/2" />
            <div className="skeleton h-24 w-full" />
            <div className="skeleton h-16 w-full" />
            <div className="skeleton h-16 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!missionData) return null;

  const stepState = (key: string): 'done' | 'active' | 'pending' => {
    if (key === 'manifest') return 'done';
    if (paymentStatus === 'success') return key === 'settled' ? 'done' : 'done';
    if (paymentStatus === 'waiting_ussd') return key === 'ussd' ? 'active' : 'pending';
    return key === 'ussd' ? 'pending' : 'pending';
  };

  return (
    <div className="grid min-h-[100dvh] lg:grid-cols-12">
      {/* ── Left rail — manifest & status (lg only) ───────────────────── */}
      <aside className="relative hidden overflow-hidden border-r border-[var(--st-line)] p-12 lg:col-span-7 lg:flex lg:flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 left-[-8%] h-[480px] w-[480px] rounded-full bg-[var(--st-accent-soft)] blur-[130px]"
        />

        {/* Wordmark */}
        <div className="relative flex items-center gap-2.5">
          <span className="grid size-10 place-items-center rounded-xl bg-[var(--st-accent-soft)] text-[var(--st-accent)]">
            <Route size={19} strokeWidth={1.75} />
          </span>
          <span className="text-lg font-semibold tracking-tight">EataLyft</span>
          <span className="ml-3 flex items-center gap-2 rounded-full border border-[var(--st-line)] px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--st-muted)]">
            <ShieldCheck size={11} className="text-[var(--st-accent)]" />
            Secure Settlement Node
          </span>
        </div>

        {/* Manifest */}
        <div className="relative mt-24">
          <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--st-muted)]">
            Outstanding balance
          </p>
          <p className="mt-4 font-mono text-6xl font-semibold tracking-tight text-[var(--st-text)]">
            {amount.toLocaleString()}
            <span className="ml-2 text-xl text-[var(--st-accent)]">XAF</span>
          </p>
          <div className="mt-8 flex items-center gap-4">
            <span className="grid size-14 place-items-center rounded-2xl bg-[var(--st-accent-soft)] text-[var(--st-accent)]">
              <MissionIcon size={26} strokeWidth={1.75} />
            </span>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--st-faint)]">
                Mission #{missionId.slice(0, 8)}
              </p>
              <p className="mt-1 text-lg font-medium capitalize">{missionType} settlement</p>
            </div>
          </div>
        </div>

        {/* Status rail */}
        <div className="relative mt-20 max-w-sm">
          {STATUS_STEPS.map((s, i) => {
            const state = stepState(s.key);
            return (
              <div key={s.key} className="flex items-start gap-4">
                <div className="flex flex-col items-center">
                  <motion.span
                    initial={false}
                    animate={{
                      backgroundColor:
                        state === 'done' ? '#34d399' :
                        state === 'active' ? '#c74f38' : 'rgba(244,244,245,0.12)',
                    }}
                    transition={spring}
                    className="grid size-6 place-items-center rounded-full"
                  >
                    {state === 'done' ? (
                      <Check size={13} strokeWidth={3} className="text-[#0b0b0d]" />
                    ) : state === 'active' ? (
                      <span className="st-pulse inline-block size-2 rounded-full bg-[var(--st-text)]" />
                    ) : null}
                  </motion.span>
                  {i < STATUS_STEPS.length - 1 && (
                    <span className="my-1 h-8 w-px bg-[var(--st-line)]" />
                  )}
                </div>
                <div className={state === 'pending' ? 'text-[var(--st-faint)]' : 'text-[var(--st-muted)]'}>
                  <p className="text-sm font-medium">{s.label}</p>
                </div>
              </div>
            );
          })}
        </div>

        <p className="relative mt-auto flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.24em] text-[var(--st-faint)]">
          <ShieldCheck size={12} className="text-[var(--st-accent)]" />
          Protected by EataPay · Protocol AM-04
        </p>
      </aside>

      {/* ── Right — action panel ──────────────────────────────────────── */}
      <main className="relative flex items-center justify-center p-6 md:p-12 lg:col-span-5">
        {/* Compact mobile header */}
        <div className="absolute left-6 top-6 flex items-center gap-2.5 lg:hidden">
          <span className="grid size-9 place-items-center rounded-xl bg-[var(--st-accent-soft)] text-[var(--st-accent)]">
            <Route size={17} strokeWidth={1.75} />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">EataLyft · Settle</span>
        </div>

        <div className="w-full max-w-md">
          <AnimatePresence mode="wait">
            {paymentStatus === 'success' ? (
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={spring}
                className="relative overflow-hidden rounded-[2.5rem] border border-[var(--st-line)] bg-[var(--st-surface)] p-10"
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute -top-20 right-[-10%] h-64 w-64 rounded-full bg-[rgba(52,211,153,0.12)] blur-[90px]"
                />
                <div className="relative flex flex-col items-center text-center">
                  <motion.span
                    initial={{ scale: 0, rotate: -30 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 160, damping: 14 }}
                    className="grid size-20 place-items-center rounded-[1.6rem] border border-[rgba(52,211,153,0.25)] bg-[rgba(52,211,153,0.1)] text-[var(--st-ok)]"
                  >
                    <Check size={38} strokeWidth={2.5} />
                  </motion.span>
                  <h2 className="mt-8 text-3xl font-semibold tracking-tighter">Settlement complete</h2>
                  <p className="mt-3 max-w-[38ch] text-sm leading-relaxed text-[var(--st-muted)]">
                    Your mission is fully authorized and synchronized with the grid.
                  </p>
                  <button
                    onClick={() => router.push('/user/dashboard')}
                    className="mt-10 flex w-full items-center justify-between rounded-2xl bg-[var(--st-accent)] px-6 py-4 text-sm font-medium text-white transition-colors hover:bg-[var(--st-accent-strong)] active:scale-[0.98]"
                  >
                    Return to Hub
                    <ArrowRight size={18} strokeWidth={2} />
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="form"
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                transition={spring}
                className="space-y-8"
              >
                {/* Mobile manifest summary */}
                <div className="flex items-center justify-between rounded-[1.6rem] border border-[var(--st-line)] bg-[var(--st-surface)] px-6 py-5 lg:hidden">
                  <div className="flex items-center gap-3">
                    <span className="grid size-11 place-items-center rounded-xl bg-[var(--st-accent-soft)] text-[var(--st-accent)]">
                      <MissionIcon size={20} strokeWidth={1.75} />
                    </span>
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--st-faint)]">
                        #{missionId.slice(0, 8)}
                      </p>
                      <p className="text-sm font-medium capitalize">{missionType} settlement</p>
                    </div>
                  </div>
                  <p className="font-mono text-xl font-semibold tracking-tight">
                    {amount.toLocaleString()}
                    <span className="ml-1 text-[11px] text-[var(--st-accent)]">XAF</span>
                  </p>
                </div>

                {paymentStatus === 'waiting_ussd' ? (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3 }}
                    className="relative overflow-hidden rounded-[2.5rem] border border-[var(--st-line)] bg-[var(--st-surface)] p-10"
                  >
                    <div className="flex flex-col items-center py-6 text-center">
                      <motion.span
                        animate={{ y: [0, -6, 0] }}
                        transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}
                        className="grid size-20 place-items-center rounded-[1.6rem] bg-[var(--st-accent-soft)] text-[var(--st-accent)]"
                      >
                        <Smartphone size={36} strokeWidth={1.75} />
                      </motion.span>
                      <h3 className="mt-8 text-xl font-semibold tracking-tight">Handshake active</h3>
                      <p className="mt-3 max-w-[34ch] text-sm leading-relaxed text-[var(--st-muted)]">
                        Authorize the USSD prompt on your handset to synchronize the payment.
                      </p>
                      <div className="mt-8 h-1 w-48 overflow-hidden rounded-full bg-[var(--st-line)]">
                        <div className="st-flow-line h-full w-1/3 rounded-full bg-[var(--st-accent)]" />
                      </div>
                      <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.24em] text-[var(--st-faint)]">
                        {momoService} Mobile Money
                      </p>
                    </div>
                  </motion.div>
                ) : (
                  <>
                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--st-accent)]">
                        Authorize payment
                      </p>
                      <h1 className="mt-4 text-4xl font-semibold leading-[0.98] tracking-tighter">
                        Complete your
                        <br />
                        <span className="text-[var(--st-muted)]">{missionType} mission.</span>
                      </h1>
                    </div>

                    <div className="space-y-8 rounded-[2.5rem] border border-[var(--st-line)] bg-[var(--st-surface)] p-8">
                      {/* Provider selector */}
                      <div className="space-y-3">
                        <p className="text-sm font-medium">Mobile money provider</p>
                        <div className="grid grid-cols-2 gap-3">
                          {(['MTN', 'ORANGE'] as const).map((svc) => (
                            <button
                              key={svc}
                              onClick={() => setMomoService(svc)}
                              className={`flex flex-col items-center gap-2.5 rounded-2xl border-2 px-4 py-5 transition-all duration-300 active:scale-[0.98] ${
                                momoService === svc
                                  ? 'border-[var(--st-accent)] bg-[var(--st-accent-soft)]'
                                  : 'border-[var(--st-line)] bg-transparent opacity-45 hover:opacity-80'
                              }`}
                            >
                              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em]">
                                {svc === 'MTN' ? 'MTN MoMo' : 'Orange Money'}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Phone field — label above, helper, error below (Rule 6) */}
                      <div className="space-y-2">
                        <label htmlFor="momo-number" className="block text-sm font-medium">
                          Payment handset number
                        </label>
                        <div className="relative">
                          <Smartphone className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[var(--st-faint)]" />
                          <input
                            id="momo-number"
                            inputMode="tel"
                            autoComplete="tel"
                            placeholder="6XX XXX XXX"
                            value={momoNumber}
                            onChange={(e) => {
                              setMomoNumber(e.target.value);
                              if (momoError) setMomoError('');
                              if (formError) setFormError('');
                            }}
                            className={`w-full rounded-2xl border bg-[var(--st-surface-2)] py-4 pl-12 pr-4 font-mono text-lg tracking-[0.2em] text-[var(--st-text)] placeholder:text-[var(--st-faint)] focus:outline-none focus:ring-1 ${
                              momoError
                                ? 'border-red-500/50 focus:ring-red-500/40'
                                : 'border-[var(--st-line)] focus:border-[var(--st-accent)] focus:ring-[var(--st-accent)]/30'
                            }`}
                          />
                        </div>
                        <p className="text-xs leading-relaxed text-[var(--st-faint)]">
                          We use this number to push the USSD confirmation prompt.
                        </p>
                        <AnimatePresence>
                          {momoError && (
                            <motion.p
                              initial={{ opacity: 0, y: -4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -4 }}
                              transition={spring}
                              className="text-sm font-medium text-red-400"
                            >
                              {momoError}
                            </motion.p>
                          )}
                        </AnimatePresence>
                      </div>

                      {/* Top-level form error (dispatch failure) */}
                      <AnimatePresence>
                        {formError && (
                          <motion.div
                            initial={{ opacity: 0, y: -6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={spring}
                            className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm leading-relaxed text-red-300"
                          >
                            {formError}
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div className="flex items-center justify-between border-t border-[var(--st-line)] pt-5">
                        <span className="text-sm text-[var(--st-muted)]">
                          Total incl. 2% protocol fee
                        </span>
                        <span className="font-mono text-sm font-medium">
                          {Math.ceil(amount * 1.02).toLocaleString()} XAF
                        </span>
                      </div>

                      <motion.button
                        onClick={() => void handleSettle()}
                        whileTap={{ scale: 0.97 }}
                        disabled={isProcessing || !momoNumber}
                        className="group flex w-full items-center justify-between rounded-2xl bg-[var(--st-accent)] px-6 py-4 text-sm font-medium text-white shadow-[0_16px_40px_-12px_rgba(199,79,56,0.45)] transition-colors hover:bg-[var(--st-accent-strong)] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <span>{isProcessing ? 'Syncing…' : 'Authorize settle'}</span>
                        <ArrowRight
                          size={18}
                          strokeWidth={2}
                          className="transition-transform duration-300 group-hover:translate-x-1"
                        />
                      </motion.button>
                    </div>
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}

export default function PublicSettlementPage() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <SettleContent />
    </Suspense>
  );
}
