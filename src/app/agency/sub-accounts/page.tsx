'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useUser, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { doc, collection, query, where, getDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
    ArrowLeft, Plus, Users, MapPin, Phone, Mail, Copy, CheckCircle2,
    Trash2, ShieldCheck, Clock, LayoutDashboard, Activity, QrCode,
    Bus, Settings, UserCheck, Building2, Link2, AlertTriangle, Lock, Zap
} from 'lucide-react';
import Link from 'next/link';
import AgencyNav from '@/components/agency/agency-nav';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/firebase';

type SubAccount = {
    id: string;
    managerName: string;
    email: string;
    phoneNumber: string;
    stationName: string;
    status: 'pending' | 'active' | 'accepted';
    createdAt: any;
};

type AgencyProfile = {
    id: string;
    name: string;
};

type CreateMode = 'direct' | 'invite';

export default function SubAccountsPage() {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const firestore = useFirestore();
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [resolvedAgencyId, setResolvedAgencyId] = useState<string | null>(null);
    const [agency, setAgency] = useState<AgencyProfile | null>(null);
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [createMode, setCreateMode] = useState<CreateMode>('direct');

    const [form, setForm] = useState({
        managerName: '',
        email: '',
        phoneNumber: '',
        stationName: '',
        password: '',
    });

    useEffect(() => {
        if (!user || !firestore) return;
        const resolve = async () => {
            const snap = await getDoc(doc(firestore, 'users', user.uid));
            if (snap.exists()) {
                const d = snap.data();
                const agencyId = d.role === 'sub_agent' ? d.managedAgencyId : user.uid;
                setResolvedAgencyId(agencyId);
                const agencySnap = await getDoc(doc(firestore, 'agencies', agencyId));
                if (agencySnap.exists()) {
                    setAgency({ id: agencySnap.id, ...agencySnap.data() } as AgencyProfile);
                }
            } else {
                setResolvedAgencyId(user.uid);
            }
        };
        resolve();
    }, [user, firestore]);

    const invitesQuery = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return query(
            collection(firestore, 'agencyInvites'),
            where('agencyId', '==', resolvedAgencyId)
        );
    }, [resolvedAgencyId, firestore]);

    const subAccountsQuery = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return query(
            collection(firestore, 'users'),
            where('managedAgencyId', '==', resolvedAgencyId),
            where('role', '==', 'sub_agent')
        );
    }, [resolvedAgencyId, firestore]);

    const { data: invites, isLoading: isInvitesLoading } = useCollection<SubAccount>(invitesQuery);
    const { data: activeAccounts, isLoading: isAccountsLoading } = useCollection<any>(subAccountsQuery);

    const isLoading = isUserLoading || isInvitesLoading || isAccountsLoading || resolvedAgencyId === null;

    const resetForm = () => setForm({ managerName: '', email: '', phoneNumber: '', stationName: '', password: '' });

    // Direct creation: uses Admin SDK on the server — account is immediately active
    const handleDirectCreate = async () => {
        if (!resolvedAgencyId) return;
        if (!form.managerName || !form.email || !form.stationName || !form.password) {
            toast({ variant: 'destructive', title: 'Missing Fields', description: 'Name, email, station and password are required.' });
            return;
        }
        if (form.password.length < 8) {
            toast({ variant: 'destructive', title: 'Weak Password', description: 'Password must be at least 8 characters.' });
            return;
        }
        setIsSaving(true);
        try {
            const idToken = await auth?.currentUser?.getIdToken();
            const res = await fetch('/api/agency/create-sub-manager', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${idToken}`,
                },
                body: JSON.stringify({
                    email: form.email,
                    password: form.password,
                    name: form.managerName,
                    agencyId: resolvedAgencyId,
                    stationName: form.stationName,
                    phoneNumber: form.phoneNumber,
                }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Server error');
            toast({ title: 'Account Created', description: `${form.managerName} can now log in with their email and password.` });
            resetForm();
            setIsCreateOpen(false);
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Creation Failed', description: err.message });
        } finally {
            setIsSaving(false);
        }
    };

    // Invite-link creation: creates invite doc, manager signs up via join link
    const handleInviteCreate = async () => {
        if (!resolvedAgencyId || !firestore) return;
        if (!form.managerName || !form.email || !form.stationName) {
            toast({ variant: 'destructive', title: 'Missing Fields', description: 'Please fill in all required fields.' });
            return;
        }
        setIsSaving(true);
        try {
            await addDocumentNonBlocking(collection(firestore, 'agencyInvites'), {
                agencyId: resolvedAgencyId,
                agencyName: agency?.name || 'Unknown Agency',
                managerName: form.managerName,
                email: form.email,
                phoneNumber: form.phoneNumber,
                stationName: form.stationName,
                status: 'pending',
                createdAt: serverTimestamp(),
            });
            toast({ title: 'Invite Created', description: `Share the invite link with ${form.managerName}.` });
            resetForm();
            setIsCreateOpen(false);
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        } finally {
            setIsSaving(false);
        }
    };

    const handleCreate = () => {
        if (createMode === 'direct') return handleDirectCreate();
        return handleInviteCreate();
    };

    const handleCopyLink = (inviteId: string) => {
        const link = `${window.location.origin}/signup/agency/join?invite=${inviteId}`;
        navigator.clipboard.writeText(link);
        setCopiedId(inviteId);
        setTimeout(() => setCopiedId(null), 3000);
        toast({ title: 'Link Copied', description: 'Share this link with the station manager to complete setup.' });
    };

    const handleDeleteInvite = async (inviteId: string) => {
        if (!firestore) return;
        try {
            await deleteDoc(doc(firestore, 'agencyInvites', inviteId));
            toast({ title: 'Invite Revoked', description: 'The invite link has been deactivated.' });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        }
    };

    if (isLoading) return <LoadingSpinner />;

    const pendingInvites = invites?.filter(i => i.status === 'pending') || [];
    const acceptedInvites = invites?.filter(i => i.status === 'accepted') || [];
    const activeCount = activeAccounts?.filter(a => a.id !== '_init').length || 0;

    return (
        <div className="flex min-h-screen bg-background font-display text-foreground">
            <aside className="hidden lg:flex w-72 flex-col bg-secondary/30 border-r border-border/50 sticky top-0 h-screen p-6">
                <div className="flex items-center gap-3 mb-12">
                    <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
                        <span className="text-white font-black italic text-2xl">E</span>
                    </div>
                    <span className="text-xl font-black tracking-tighter uppercase">Agency Pro</span>
                </div>
                <nav className="flex-1 space-y-2">
                    {[
                        { icon: LayoutDashboard, label: 'Overview', href: '/agency/dashboard' },
                        { icon: Users, label: 'Sub-Accounts', href: '/agency/sub-accounts', active: true },
                        { icon: QrCode, label: 'Ticket Scanner', href: '/agency/scan' },
                        { icon: Activity, label: 'Missions', href: '/agency/trips' },
                        { icon: Bus, label: 'Fleet', href: '/agency/fleet' },
                        { icon: Settings, label: 'Config', href: '/agency/profile' },
                    ].map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            "w-full flex items-center gap-4 px-4 h-12 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all",
                            item.active ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}>
                            <item.icon size={16} />
                            {item.label}
                        </Link>
                    ))}
                </nav>
            </aside>

            <main className="flex-1 flex flex-col relative overflow-x-hidden pb-32">
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between shadow-sm">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 lg:hidden" onClick={() => router.back()}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">Station Network</span>
                            <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Sub-Accounts</h1>
                        </div>
                    </div>
                    <Button onClick={() => setIsCreateOpen(true)} className="rounded-2xl h-11 px-6 font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-2">
                        <Plus size={16} /> Add Station Manager
                    </Button>
                </header>

                <div className="p-6 space-y-8 max-w-4xl mx-auto w-full">
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                        {[
                            { label: 'Active Managers', value: activeCount, icon: UserCheck, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
                            { label: 'Pending Invites', value: pendingInvites.length, icon: Clock, color: 'text-amber-500', bg: 'bg-amber-500/10' },
                            { label: 'Accepted', value: acceptedInvites.length, icon: CheckCircle2, color: 'text-primary', bg: 'bg-primary/10' },
                        ].map(stat => (
                            <div key={stat.label} className="bg-card border border-border/50 rounded-[2rem] p-6 shadow-sm">
                                <div className={cn("size-12 rounded-2xl flex items-center justify-center mb-4", stat.bg)}>
                                    <stat.icon size={24} className={stat.color} />
                                </div>
                                <p className="text-3xl font-black">{stat.value}</p>
                                <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{stat.label}</p>
                            </div>
                        ))}
                    </div>

                    {activeCount > 0 && (
                        <section>
                            <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-4">Active Station Managers</h2>
                            <div className="space-y-3">
                                {activeAccounts?.filter(a => a.id !== '_init').map((account: any) => (
                                    <div key={account.id} className="bg-card border border-border/50 rounded-[2rem] p-6 flex items-center gap-6">
                                        <div className="size-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                                            <UserCheck size={24} className="text-emerald-500" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="font-black text-sm uppercase tracking-tighter">{account.name || account.displayName || 'Unknown'}</p>
                                            <p className="text-[10px] font-bold text-primary uppercase tracking-widest mt-0.5">{account.stationName || '—'}</p>
                                            <p className="text-[9px] text-muted-foreground uppercase tracking-widest mt-1 opacity-60">{account.email}</p>
                                        </div>
                                        <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/20 font-black text-[8px] uppercase h-5">Active</Badge>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {pendingInvites.length > 0 && (
                        <section>
                            <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground mb-4">Pending Invites</h2>
                            <div className="space-y-3">
                                {pendingInvites.map(invite => (
                                    <div key={invite.id} className="bg-card border border-border/50 rounded-[2rem] p-6">
                                        <div className="flex items-start gap-4 mb-4">
                                            <div className="size-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                                                <Clock size={24} className="text-amber-500" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-black text-sm uppercase tracking-tighter">{invite.managerName}</p>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <MapPin size={10} className="text-primary" />
                                                    <p className="text-[10px] font-bold text-primary uppercase tracking-widest">{invite.stationName}</p>
                                                </div>
                                                <p className="text-[9px] text-muted-foreground uppercase tracking-widest mt-1 opacity-60">{invite.email}</p>
                                            </div>
                                            <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20 font-black text-[8px] uppercase h-5 shrink-0">Pending</Badge>
                                        </div>
                                        <div className="flex gap-3">
                                            <Button
                                                variant="outline"
                                                className="flex-1 h-11 rounded-2xl font-black text-[10px] uppercase tracking-widest gap-2 border-primary/20"
                                                onClick={() => handleCopyLink(invite.id)}
                                            >
                                                {copiedId === invite.id ? <CheckCircle2 size={14} className="text-emerald-500" /> : <Copy size={14} />}
                                                {copiedId === invite.id ? 'Copied!' : 'Copy Invite Link'}
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="icon"
                                                className="size-11 rounded-2xl border-destructive/20 text-destructive hover:bg-destructive hover:text-white"
                                                onClick={() => handleDeleteInvite(invite.id)}
                                            >
                                                <Trash2 size={16} />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {activeCount === 0 && pendingInvites.length === 0 && (
                        <div className="py-40 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                            <Building2 size={64} className="text-muted-foreground" />
                            <div className="space-y-2">
                                <h3 className="text-2xl font-black uppercase tracking-tighter">No Station Managers</h3>
                                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                                    Create sub-accounts for your station managers to let them operate independently.
                                </p>
                            </div>
                            <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px] border-border" onClick={() => setIsCreateOpen(true)}>
                                Add First Manager
                            </Button>
                        </div>
                    )}

                    <div className="p-6 rounded-[2rem] bg-secondary/30 border border-border/50 space-y-3">
                        <div className="flex items-center gap-3">
                            <ShieldCheck size={16} className="text-emerald-500" />
                            <span className="text-[10px] font-black uppercase tracking-widest">Account Security</span>
                        </div>
                        <p className="text-[10px] font-bold text-muted-foreground leading-relaxed uppercase tracking-wide">
                            <span className="text-foreground">Direct Create</span> — account is instantly active. Manager logs in with the email &amp; password you set.<br />
                            <span className="text-foreground">Invite Link</span> — manager receives a link and sets their own password when signing up.<br />
                            All accounts are created server-side and scoped to their assigned station only.
                        </p>
                    </div>
                </div>
            </main>

            <Dialog open={isCreateOpen} onOpenChange={(v) => { setIsCreateOpen(v); if (!v) resetForm(); }}>
                <DialogContent className="rounded-[2.5rem] border-border/50 max-w-md mx-4 p-8">
                    <DialogHeader className="mb-4">
                        <DialogTitle className="font-black text-xl uppercase tracking-tighter">New Station Manager</DialogTitle>
                        <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                            Choose how to onboard this manager.
                        </DialogDescription>
                    </DialogHeader>

                    {/* Mode toggle */}
                    <div className="flex bg-secondary/50 rounded-2xl p-1 mb-5">
                        {([
                            { key: 'direct', label: 'Direct Create', icon: Zap },
                            { key: 'invite', label: 'Invite Link', icon: Link2 },
                        ] as { key: CreateMode; label: string; icon: any }[]).map(({ key, label, icon: Icon }) => (
                            <button
                                key={key}
                                onClick={() => setCreateMode(key)}
                                className={cn(
                                    "flex-1 flex items-center justify-center gap-2 h-10 rounded-xl font-black text-[9px] uppercase tracking-widest transition-all",
                                    createMode === key
                                        ? "bg-background shadow-sm text-foreground"
                                        : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <Icon size={12} />
                                {label}
                            </button>
                        ))}
                    </div>

                    <div className="space-y-4">
                        {[
                            { field: 'managerName', label: 'Full Name *', placeholder: 'e.g. Jean Dupont', icon: Users, type: 'text' },
                            { field: 'stationName', label: 'Station / Location *', placeholder: 'e.g. Commercial Ave, Douala', icon: MapPin, type: 'text' },
                            { field: 'email', label: 'Email Address *', placeholder: 'manager@email.com', icon: Mail, type: 'email' },
                            { field: 'phoneNumber', label: 'Phone Number', placeholder: '+237 6XX XXX XXX', icon: Phone, type: 'tel' },
                            ...(createMode === 'direct' ? [{ field: 'password', label: 'Temporary Password *', placeholder: 'Min 8 characters', icon: Lock, type: 'password' }] : []),
                        ].map(({ field, label, placeholder, icon: Icon, type }) => (
                            <div key={field} className="space-y-2">
                                <Label className="text-[9px] font-black uppercase tracking-widest">{label}</Label>
                                <div className="relative">
                                    <Icon size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                        type={type}
                                        className="pl-10 h-12 rounded-2xl bg-secondary/30 border-border/50 font-bold text-sm"
                                        placeholder={placeholder}
                                        value={(form as any)[field]}
                                        onChange={e => setForm(prev => ({ ...prev, [field]: e.target.value }))}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    {createMode === 'direct' && (
                        <p className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest mt-3 flex items-center gap-2">
                            <ShieldCheck size={12} />
                            Account created securely on the server — no invite link needed.
                        </p>
                    )}
                    {createMode === 'invite' && (
                        <p className="text-[9px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-widest mt-3 flex items-center gap-2">
                            <AlertTriangle size={12} />
                            An invite link will be generated — copy it and share with the manager.
                        </p>
                    )}

                    <DialogFooter className="mt-5 gap-3">
                        <Button variant="outline" className="flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-[10px]" onClick={() => setIsCreateOpen(false)}>
                            Cancel
                        </Button>
                        <Button
                            className="flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20"
                            onClick={handleCreate}
                            disabled={isSaving}
                        >
                            {isSaving ? 'Creating…' : createMode === 'direct' ? 'Create Account' : 'Generate Invite'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <AgencyNav />
        </div>
    );
}
