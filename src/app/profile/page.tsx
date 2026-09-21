'use client';

/**
 * EataLyft Horizon — Profile (mobile-first redesign).
 *
 * Sections (top → bottom): identity card · 4 stats · EataPay wallet ·
 * Account menu · Preferences menu (live values from user doc) · Premium
 * subscription · Activity summary (this-month vs prev-month % delta) ·
 * Log Out.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowUpRight,
  Bell,
  ChevronRight,
  Crown,
  Eye,
  EyeOff,
  Globe,
  HeartHandshake,
  Lock,
  LogOut,
  MapPin as MapPinIcon,
  Moon,
  Sun,
  Settings,
  ShieldCheck,
  Star,
  Box,
  ShoppingBag,
  Car,
  CreditCard,
  Plus,
  Send,
  Receipt,
  CheckCircle2,
  User as UserIcon,
  Utensils,
  Accessibility,
  ChevronDown,
} from 'lucide-react';
import { collection, doc, query, where, updateDoc } from 'firebase/firestore';
import { useUser, useAuth, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import LoadingSpinner from '@/components/loading-spinner';
import BottomNav from '@/components/bottom-nav';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { BorderAvatar } from '@/components/shadcn-space/avatar/avatar-04';
import { performLogout } from '@/lib/logout';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useModules } from '@/hooks/use-modules';
import { KycStatusBanner } from '@/components/kyc/KycStatusBanner';
import { VerifiedBadge } from '@/components/shared/VerifiedBadge';
import { Trash2, AlertTriangle } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

type Preferences = {
  defaultRideType?: string;
  foodPreferences?: string[];
  accessibility?: { largeText?: boolean; reduceMotion?: boolean; screenReader?: boolean };
  notifications?: Record<string, boolean>;
  privacy?: Record<string, boolean>;
};
type Subscription = { active?: boolean; planId?: string; planName?: string; expiresAt?: any };
type UserProfile = {
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  phone?: string;
  email?: string;
  isVerified?: boolean;
  profileComplete?: boolean;
  rating?: number;
  preferences?: Preferences;
  subscription?: Subscription;
};

export default function ProfilePage() {
  const { user, isUserLoading } = useUser();
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();
  const { isModuleActive } = useModules();
  const { language, t } = useTranslation();
  const [hideBalance, setHideBalance] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [period, setPeriod] = useState<'This Month' | 'Last Month' | 'All Time'>('This Month');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isUserLoading && !user) router.replace('/login');
    setTheme((localStorage.getItem('theme') as any) || 'light');
  }, [isUserLoading, user, router]);

  const userRef   = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'users', user.uid) : null, [firestore, user]);
  const walletRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'wallets', user.uid) : null, [firestore, user]);

  const { data: profile, isLoading: profileLoading } = useDoc<UserProfile>(userRef);
  const { data: wallet,  isLoading: walletLoading }  = useDoc<{ balance?: number }>(walletRef);

  // All-time totals (any status)
  const ridesAllQ   = useMemoFirebase(() => (firestore && user && isModuleActive('lyftgo')) ? query(collection(firestore, 'rides'), where('userId', '==', user.uid)) : null, [firestore, user, isModuleActive]);
  const ordersAllQ  = useMemoFirebase(() => (firestore && user && isModuleActive('food_delivery')) ? query(collection(firestore, 'food_orders'), where('userId', '==', user.uid)) : null, [firestore, user, isModuleActive]);
  const parcelsAllQ = useMemoFirebase(() => (firestore && user && isModuleActive('parcel_mail')) ? query(collection(firestore, 'parcels'), where('userId', '==', user.uid)) : null, [firestore, user, isModuleActive]);

  const { data: ridesAll }   = useCollection<any>(ridesAllQ);
  const { data: ordersAll }  = useCollection<any>(ordersAllQ);
  const { data: parcelsAll } = useCollection<any>(parcelsAllQ);

  // Derive monthly buckets and % delta vs previous month
  const stats = useMemo(() => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const startOfPrev  = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    const ts = (d: any): number => {
      if (!d) return 0;
      if (typeof d?.toDate === 'function') return d.toDate().getTime();
      if (typeof d?.seconds === 'number') return d.seconds * 1000;
      const t = new Date(d).getTime();
      return Number.isNaN(t) ? 0 : t;
    };

    const bucket = (rows: any[] | null | undefined, dateField: string, amountField?: string) => {
      const safe = (rows || []).filter(r => r.id !== '_init');
      const inThis = safe.filter(r => ts(r[dateField] || r.createdAt || r.transactionDate) >= startOfMonth);
      const inPrev = safe.filter(r => {
        const t = ts(r[dateField] || r.createdAt || r.transactionDate);
        return t >= startOfPrev && t < startOfMonth;
      });
      const list = period === 'Last Month' ? inPrev : period === 'All Time' ? safe : inThis;
      const sum  = amountField ? list.reduce((s, r) => s + (Number(r[amountField]) || 0), 0) : list.length;
      const prev = amountField ? inPrev.reduce((s, r) => s + (Number(r[amountField]) || 0), 0) : inPrev.length;
      const cur  = amountField ? inThis.reduce((s, r) => s + (Number(r[amountField]) || 0), 0) : inThis.length;
      const pct  = prev === 0 ? (cur > 0 ? 100 : 0) : Math.round(((cur - prev) / prev) * 100);
      return { value: sum, pct };
    };

    const r = bucket(ridesAll,   'createdAt');
    const o = bucket(ordersAll,  'createdAt');
    const p = bucket(parcelsAll, 'createdAt');
    const totalSpentRows = [
      ...(ridesAll || []).map(r => ({ ...r, _amt: Number(r.fare || 0) })),
      ...(ordersAll || []).map(r => ({ ...r, _amt: Number(r.total || r.totalAmount || 0) })),
      ...(parcelsAll || []).map(r => ({ ...r, _amt: Number(r.price || 0) })),
    ];
    const t = bucket(totalSpentRows, 'createdAt', '_amt');

    return {
      rides:      { value: r.value, pct: r.pct },
      orders:     { value: o.value, pct: o.pct },
      parcels:    { value: p.value, pct: p.pct },
      totalSpent: { value: t.value, pct: t.pct },
    };
  }, [ridesAll, ordersAll, parcelsAll, period]);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    localStorage.setItem('theme', next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    if (firestore && user) updateDoc(doc(firestore, 'users', user.uid), { 'preferences.theme': next }).catch(() => {});
  };

  const handleLogout = () => { if (auth) performLogout(auth, '/login'); };

  const handleDeleteAccount = async () => {
    if (deleteConfirm !== 'DELETE') return;
    setDeleting(true);
    try {
      const res = await fetch('/api/auth/delete-account', { method: 'POST' });
      if (!res.ok) throw new Error('Deletion failed');
      router.replace('/');
    } catch {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  if (isUserLoading || !user || profileLoading) return <LoadingSpinner />;

  const fullName = [profile?.firstName, profile?.lastName].filter(Boolean).join(' ').trim() || user.displayName || 'EataLyft User';
  const initials = (fullName.split(' ').map(p => p[0] || '').join('').slice(0, 2) || 'U').toUpperCase();
  const phone = profile?.phoneNumber || profile?.phone || user.phoneNumber || '';
  const email = profile?.email || user.email || '';
  const balance = wallet?.balance ?? 0;
  const rideTypeLabel = (profile?.preferences?.defaultRideType || 'lyftgo').toUpperCase();
  const langLabel = language === 'fr' ? 'Français' : 'English';

  const subActive = profile?.subscription?.active === true;
  const subPlanName = profile?.subscription?.planName || 'EataLyft Premium';

  // Profile completion — computed from fields, not a stored flag
  const completionItems = [
    { label: 'Full name',      done: !!(profile?.firstName || user.displayName?.trim()) },
    { label: 'Last name',      done: !!profile?.lastName },
    { label: 'Email address',  done: !!(profile?.email || user.email) },
    { label: 'Phone number',   done: !!(profile?.phoneNumber || profile?.phone || user.phoneNumber) },
    { label: 'Profile photo',  done: !!user.photoURL },
  ];
  const completedCount  = completionItems.filter(i => i.done).length;
  const profileComplete = completedCount === completionItems.length;

  const fmtAvg = (n: number | undefined) => (n != null ? n.toFixed(1) : '5.0');
  const ratingValue = profile?.rating ?? 4.8;

  return (
    <div className="min-h-screen-d bg-background text-foreground font-body antialiased flex flex-col">
      {/* Header */}
      <header
        className="sticky top-0 z-40 bg-background/95 backdrop-blur-xl border-b border-border/30"
        style={{ paddingTop: 'env(safe-area-inset-top, 0)' }}
      >
        <div className="max-w-xl mx-auto w-full px-5 pt-3 pb-3 flex items-center justify-between">
          <span className="size-10" aria-hidden />
          <h1 className="text-lg font-black tracking-tight">Profile</h1>
          <Link href="/profile/settings" aria-label="Settings" className="size-10 rounded-full bg-secondary/50 hover:bg-secondary flex items-center justify-center transition-colors">
            <Settings size={18} />
          </Link>
        </div>
      </header>

      <main
        className="flex-1 max-w-xl mx-auto w-full px-5 pt-4 space-y-5"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0) + 7rem)' }}
      >
        {/* Identity card */}
        <Link
          href="/profile/edit"
          className="block rounded-2xl bg-zinc-900 dark:bg-zinc-950 text-white p-4 shadow-xl active:scale-[0.99] transition-transform"
        >
          <div className="flex items-center gap-4">
            {user.photoURL ? (
              <BorderAvatar
                className="size-16 shrink-0"
                src={user.photoURL}
                alt={fullName}
                fallback={initials}
              />
            ) : (
              <Avatar className="size-16 shrink-0 border-2 border-white/10 shadow-lg">
                <AvatarFallback className="bg-zinc-800 text-lg font-black text-white">{initials}</AvatarFallback>
              </Avatar>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-base font-black tracking-tight truncate">{fullName}</p>
                {profile?.isVerified && <VerifiedBadge size="sm" className="shrink-0" />}
                {profileComplete && !profile?.isVerified && (
                  <span className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/30">
                    <CheckCircle2 size={11} className="text-emerald-400 fill-emerald-400/20" />
                    <span className="text-[9px] font-black text-emerald-400 uppercase tracking-widest">Complete</span>
                  </span>
                )}
              </div>
              {phone && <p className="text-[12px] text-white/70 mt-0.5 truncate">{phone}</p>}
              {email && <p className="text-[11px] text-white/50 truncate">{email}</p>}
              {!profileComplete && (
                <p className="text-[11px] text-amber-400/80 mt-1 font-bold">{completedCount}/{completionItems.length} profile fields complete</p>
              )}
            </div>
          </div>

          {/* Stats row */}
          <div className="mt-4 grid grid-cols-4 gap-2 pt-3 border-t border-white/10">
            <StatCell icon={Car} value={(ridesAll || []).length.toLocaleString()} label="Rides" tone="white" />
            <StatCell icon={ShoppingBag} value={(ordersAll || []).length.toLocaleString()} label="Orders" tone="white" />
            <StatCell icon={Box} value={(parcelsAll || []).length.toLocaleString()} label="Parcels" tone="white" />
            <StatCell icon={Star} value={fmtAvg(ratingValue)} label="Rating" tone="white" amber />
          </div>
        </Link>

        {/* Profile Completion Banner — shown only when profile is incomplete */}
        {!profileComplete && (
          <Link
            href="/profile/edit"
            className="block rounded-2xl bg-amber-500/10 border border-amber-500/30 p-4 active:scale-[0.99] transition-transform"
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <p className="text-sm font-black tracking-tight text-amber-700 dark:text-amber-400">Complete your profile</p>
                <p className="text-xs text-muted-foreground mt-0.5">Add your details to unlock the profile checkmark.</p>
              </div>
              <span className="shrink-0 size-9 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center">
                <UserIcon size={16} className="text-amber-600 dark:text-amber-400" />
              </span>
            </div>

            {/* Progress bar */}
            <div className="w-full h-1.5 rounded-full bg-amber-500/15 overflow-hidden mb-2">
              <div
                className="h-full rounded-full bg-amber-500 transition-all"
                style={{ width: `${(completedCount / completionItems.length) * 100}%` }}
              />
            </div>
            <p className="text-[10px] font-black text-amber-600/70 dark:text-amber-500/70 uppercase tracking-widest mb-3">
              {completedCount} of {completionItems.length} complete
            </p>

            {/* Checklist */}
            <div className="grid grid-cols-2 gap-1.5">
              {completionItems.map(item => (
                <div key={item.label} className="flex items-center gap-1.5">
                  <CheckCircle2
                    size={13}
                    className={item.done ? 'text-emerald-500' : 'text-muted-foreground/30'}
                  />
                  <span className={cn(
                    'text-[11px] font-bold',
                    item.done ? 'text-foreground line-through decoration-muted-foreground/40' : 'text-muted-foreground',
                  )}>{item.label}</span>
                </div>
              ))}
            </div>

            <div className="mt-3 flex items-center gap-1.5 text-xs font-black text-amber-600 dark:text-amber-400">
              Complete now <ChevronRight size={14} />
            </div>
          </Link>
        )}

        {/* KYC Status Banner */}
        <KycStatusBanner
          kycStatus={(profile as any)?.kycStatus}
          rejectionReason={(profile as any)?.rejectionReason}
        />

        {/* EataPay Wallet */}
        <section className="rounded-2xl bg-card border border-border/50 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-widest text-muted-foreground">EataPay Wallet</span>
            <button type="button" onClick={() => setHideBalance(v => !v)} className="text-muted-foreground hover:text-foreground" aria-label={hideBalance ? 'Show balance' : 'Hide balance'}>
              {hideBalance ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <p className="text-2xl font-black tracking-tight mt-1">
            {walletLoading ? '...' : (hideBalance ? 'XAF ••••••' : `XAF ${balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <ActionPill icon={Plus} label="Add Money" href="/profile/wallet?action=topup" />
            <ActionPill icon={Send} label="Send" href="/profile/wallet/send" />
            <ActionPill icon={Receipt} label="Transactions" href="/profile/wallet" />
          </div>
        </section>

        {/* Account */}
        <SectionHeading>Account</SectionHeading>
        <MenuList>
          <MenuRow icon={UserIcon}     label="Personal Information" href="/profile/edit" />
          <MenuRow
            icon={ShieldCheck}
            label={t('kyc_menu')}
            href="/profile/verify"
            trailing={(() => {
              const s = (profile as any)?.kycStatus;
              if (s === 'approved') return t('kyc_menu_verified');
              if (s === 'pending') return t('kyc_menu_pending');
              if (s === 'rejected') return t('kyc_menu_rejected');
              return t('kyc_menu_none');
            })()}
          />
          <MenuRow icon={Lock}         label="Security"             href="/profile/security" />
          <MenuRow icon={CreditCard}   label="Payment Methods"      href="/profile/payment-methods" />
          <MenuRow icon={MapPinIcon}   label="Saved Addresses"      href="/profile/addresses" />
          <MenuRow icon={Bell}         label="Notifications"        href="/profile/notifications" />
          <MenuRow icon={ShieldCheck}  label="Privacy"              href="/profile/privacy" />
        </MenuList>

        {/* Preferences */}
        <SectionHeading>Preferences</SectionHeading>
        <MenuList>
          {isModuleActive('lyftgo') && <MenuRow icon={Car} label="Default Ride Type" trailing={rideTypeLabel} href="/profile/preferences" />}
          {isModuleActive('food_delivery') && <MenuRow icon={Utensils} label="Food Preferences" trailing={(profile?.preferences?.foodPreferences?.length || 0) ? `${profile?.preferences?.foodPreferences!.length} chosen` : 'Set'} href="/profile/preferences" />}
          <MenuRow icon={Globe}         label="Language"          trailing={langLabel}                     href="/profile/settings" />
          <MenuRow
            icon={theme === 'dark' ? Moon : Sun}
            label="Theme"
            trailing={theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
            onClick={toggleTheme}
          />
          <MenuRow icon={Accessibility} label="Accessibility"     href="/profile/preferences" />
        </MenuList>

        {/* Premium Subscription */}
        <Link
          href="/profile/subscriptions"
          className="block rounded-2xl bg-zinc-900 dark:bg-zinc-950 text-white p-4 shadow-xl active:scale-[0.99] transition-transform"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-base font-black tracking-tight">{subPlanName}</p>
                {subActive ? (
                  <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase tracking-widest">Active</span>
                ) : (
                  <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 uppercase tracking-widest">Inactive</span>
                )}
              </div>
              <p className="text-[12px] text-white/70 mt-1 leading-relaxed">
                Enjoy exclusive benefits and lower service fees.
              </p>
              <button
                type="button"
                onClick={(e) => { e.preventDefault(); router.push('/profile/subscriptions'); }}
                className="mt-3 h-10 px-4 rounded-xl bg-primary text-white text-xs font-black tracking-tight active:scale-95 transition-transform"
              >
                {subActive ? 'Manage Subscription' : 'Get Premium'}
              </button>
            </div>
            <div className="size-16 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Crown className="size-8 text-amber-400 fill-amber-400" />
            </div>
          </div>
        </Link>

        {/* Activity Summary */}
        <section className="rounded-2xl bg-card border border-border/50 p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-black tracking-tight">Activity Summary</h3>
            <div className="relative">
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as any)}
                className="appearance-none pr-6 pl-2 h-7 text-[11px] font-black text-foreground bg-secondary/50 border border-border/40 rounded-lg outline-none focus:border-primary/40"
              >
                <option>This Month</option>
                <option>Last Month</option>
                <option>All Time</option>
              </select>
              <ChevronDown size={11} className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>

          <div className="space-y-2.5">
            {isModuleActive('lyftgo') && <SummaryRow icon={Car} label="Rides" value={stats.rides.value} delta={stats.rides.pct} />}
            {isModuleActive('food_delivery') && <SummaryRow icon={ShoppingBag} label="Food Orders" value={stats.orders.value} delta={stats.orders.pct} />}
            {isModuleActive('parcel_mail') && <SummaryRow icon={Box} label="Parcels" value={stats.parcels.value} delta={stats.parcels.pct} />}
            <SummaryRow icon={CreditCard}  label="Total Spent"  value={`XAF ${stats.totalSpent.value.toLocaleString()}`} delta={stats.totalSpent.pct} highlight />
          </div>
        </section>

        {/* Logout */}
        <button
          type="button"
          onClick={handleLogout}
          className="w-full h-13 min-h-[3.25rem] rounded-2xl border border-destructive/30 text-destructive bg-destructive/5 hover:bg-destructive hover:text-white text-sm font-black tracking-tight flex items-center justify-center gap-2 active:scale-[0.99] transition-all"
        >
          <LogOut size={16} /> Log Out
        </button>

        {/* Danger Zone */}
        <section className="rounded-2xl border border-red-500/20 bg-red-500/5 p-4 space-y-3">
          <div className="flex items-center gap-2 text-red-600">
            <AlertTriangle size={15} />
            <span className="text-[11px] font-black uppercase tracking-widest">Danger Zone</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Permanently delete your account and all associated data. This action cannot be undone.
          </p>
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="flex items-center gap-2 text-red-600 text-xs font-black border border-red-500/30 rounded-xl px-4 py-2.5 hover:bg-red-500 hover:text-white transition-colors"
          >
            <Trash2 size={14} /> Delete My Account
          </button>
        </section>

        {/* Delete Account Dialog */}
        <Dialog open={deleteOpen} onOpenChange={v => { if (!deleting) { setDeleteOpen(v); setDeleteConfirm(''); } }}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle className="text-red-600 flex items-center gap-2"><AlertTriangle size={18} /> Delete Account</DialogTitle>
              <DialogDescription>
                This will permanently delete your account, all orders, bookings, and data. This <strong>cannot</strong> be undone.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div>
                <label className="text-xs font-bold text-muted-foreground">Type <span className="font-black text-foreground">DELETE</span> to confirm</label>
                <input
                  type="text"
                  value={deleteConfirm}
                  onChange={e => setDeleteConfirm(e.target.value)}
                  placeholder="DELETE"
                  className="mt-1.5 w-full h-10 rounded-xl border border-border bg-background px-3 text-sm font-mono focus:outline-none focus:border-red-500"
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => { setDeleteOpen(false); setDeleteConfirm(''); }}
                  className="flex-1 h-10 rounded-xl border border-border text-sm font-bold"
                  disabled={deleting}
                >Cancel</button>
                <button
                  onClick={handleDeleteAccount}
                  disabled={deleteConfirm !== 'DELETE' || deleting}
                  className="flex-1 h-10 rounded-xl bg-red-600 text-white text-sm font-black disabled:opacity-40 hover:bg-red-700 transition-colors"
                >
                  {deleting ? 'Deleting…' : 'Delete Everything'}
                </button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </main>

      <BottomNav />
    </div>
  );
}

/* ─────────── Sub-components ─────────── */

function StatCell({ icon: Icon, value, label, tone = 'foreground', amber = false }: { icon: React.ElementType; value: string; label: string; tone?: 'foreground' | 'white'; amber?: boolean }) {
  const dim = tone === 'white' ? 'text-white/60' : 'text-muted-foreground';
  const acc = tone === 'white' ? 'text-white' : 'text-foreground';
  return (
    <div className="flex flex-col items-center gap-1">
      <div className={cn('flex items-center gap-1', acc)}>
        {amber ? <Star size={11} className="fill-amber-400 text-amber-400" /> : <Icon size={11} className={dim} />}
        <span className="text-sm font-black tracking-tight">{value}</span>
      </div>
      <span className={cn('text-[9px] font-bold uppercase tracking-widest', dim)}>{label}</span>
    </div>
  );
}

function ActionPill({ icon: Icon, label, href }: { icon: React.ElementType; label: string; href: string }) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center justify-center gap-1.5 py-3 rounded-2xl bg-secondary/40 hover:bg-secondary border border-border/40 active:scale-[0.97] transition-all"
    >
      <span className="size-7 rounded-full bg-primary/10 text-primary flex items-center justify-center">
        <Icon size={14} />
      </span>
      <span className="text-[10px] font-black text-foreground tracking-tight">{label}</span>
    </Link>
  );
}

function SectionHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="text-[11px] font-black uppercase tracking-widest text-muted-foreground px-1 pt-2">{children}</h3>;
}

function MenuList({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl bg-card border border-border/50 overflow-hidden divide-y divide-border/40 shadow-sm">{children}</div>;
}

function MenuRow({ icon: Icon, label, href, trailing, onClick }: { icon: React.ElementType; label: string; href?: string; trailing?: string; onClick?: () => void }) {
  const inner = (
    <>
      <span className="size-9 rounded-xl bg-secondary text-foreground flex items-center justify-center shrink-0">
        <Icon size={16} />
      </span>
      <span className="flex-1 text-sm font-black tracking-tight text-foreground truncate">{label}</span>
      {trailing && <span className="text-xs font-bold text-muted-foreground truncate max-w-[110px]">{trailing}</span>}
      <ChevronRight size={16} className="text-muted-foreground/60 shrink-0" />
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-secondary/40 active:bg-secondary transition-colors">
        {inner}
      </button>
    );
  }
  return (
    <Link href={href || '#'} className="flex items-center gap-3 px-4 py-3.5 hover:bg-secondary/40 active:bg-secondary transition-colors">
      {inner}
    </Link>
  );
}

function SummaryRow({ icon: Icon, label, value, delta, highlight }: { icon: React.ElementType; label: string; value: number | string; delta: number; highlight?: boolean }) {
  const positive = delta >= 0;
  return (
    <div className="flex items-center gap-3">
      <span className={cn('size-9 rounded-xl flex items-center justify-center shrink-0', highlight ? 'bg-primary/10 text-primary' : 'bg-secondary text-foreground/70')}>
        <Icon size={15} />
      </span>
      <span className="flex-1 text-sm font-black tracking-tight text-foreground">{label}</span>
      <span className={cn('text-sm font-black tracking-tight', highlight ? 'text-foreground' : 'text-foreground')}>{value}</span>
      <span className={cn('text-[10px] font-black px-1.5 py-0.5 rounded-md min-w-[44px] text-center', positive ? 'text-emerald-600 bg-emerald-500/10' : 'text-rose-600 bg-rose-500/10')}>
        {positive ? '+' : ''}{delta}%
      </span>
    </div>
  );
}
