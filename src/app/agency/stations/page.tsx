'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useUser, useFirestore, useMemoFirebase, useCollection, useAuth } from '@/firebase';
import { doc, collection, query, where, getDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import LoadingSpinner from '@/components/loading-spinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
    ArrowLeft, Plus, Users, MapPin, Phone, Mail, Copy, CheckCircle2,
    Trash2, ShieldCheck, Clock, LayoutDashboard, Activity, QrCode,
    Bus, Settings, UserCheck, Building2, Link2, Lock, Zap,
    MoreVertical, ChevronRight, Globe
} from 'lucide-react';
import Link from 'next/link';
import AgencyNav from '@/components/agency/agency-nav';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

type SubAgent = {
    id: string;
    name?: string;
    displayName?: string;
    managerName?: string;
    email?: string;
    phoneNumber?: string;
    stationName?: string;
    role: string;
    status?: string;
    managedAgencyId?: string;
    createdAt?: any;
};

type Invite = {
    id: string;
    managerName: string;
    email: string;
    phoneNumber?: string;
    stationName: string;
    status: 'pending' | 'accepted';
    createdAt?: any;
};

type AgencyProfile = { id: string; name: string };
type CreateMode = 'direct' | 'invite';

export default function AgencyStationsPage() {
    const { user, isUserLoading } = useUser();
    const auth = useAuth();
    const firestore = useFirestore();
    const router = useRouter();
    const pathname = usePathname();
    const { toast } = useToast();

    const [resolvedAgencyId, setResolvedAgencyId] = useState<string | null>(null);
    const [agency, setAgency] = useState<AgencyProfile | null>(null);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [createMode, setCreateMode] = useState<CreateMode>('direct');
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [form, setForm] = useState({ managerName: '', email: '', phoneNumber: '', stationName: '', password: '' });

    useEffect(() => {
        if (!user || !firestore) return;
        const resolve = async () => {
            const snap = await getDoc(doc(firestore, 'users', user.uid));
            if (snap.exists()) {
                const d = snap.data();
                if (!['agency_manager'].includes(d.role)) { router.push('/agency/dashboard'); return; }
                const agencyId = user.uid;
                setResolvedAgencyId(agencyId);
                const aSnap = await getDoc(doc(firestore, 'agencies', agencyId));
                if (aSnap.exists()) setAgency({ id: agencyId, ...aSnap.data() } as AgencyProfile);
            } else {
                setResolvedAgencyId(user.uid);
            }
        };
        resolve();
    }, [user, firestore, router]);

    const subAgentsQuery = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return query(collection(firestore, 'users'), where('managedAgencyId', '==', resolvedAgencyId), where('role', '==', 'sub_agent'));
    }, [resolvedAgencyId, firestore]);

    const invitesQuery = useMemoFirebase(() => {
        if (!resolvedAgencyId || !firestore) return null;
        return query(collection(firestore, 'agencyInvites'), where('agencyId', '==', resolvedAgencyId));
    }, [resolvedAgencyId, firestore]);

    const { data: rawAgents, isLoading: isAgentsLoading } = useCollection<SubAgent>(subAgentsQuery);
    const { data: rawInvites, isLoading: isInvitesLoading } = useCollection<Invite>(invitesQuery);

    const stations = rawAgents?.filter(s => s.id !== '_init') ?? [];
    const pendingInvites = rawInvites?.filter(i => i.id !== '_init' && i.status === 'pending') ?? [];
    const acceptedInvites = rawInvites?.filter(i => i.id !== '_init' && i.status === 'accepted') ?? [];

    const resetForm = () => setForm({ managerName: '', email: '', phoneNumber: '', stationName: '', password: '' });

    const handleDirectCreate = async () => {
        if (!resolvedAgencyId || !auth?.currentUser) return;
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
            const idToken = await auth.currentUser!.getIdToken();
            const res = await fetch('/api/agency/create-sub-manager', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
                body: JSON.stringify({ email: form.email, password: form.password, name: form.managerName, agencyId: resolvedAgencyId, stationName: form.stationName, phoneNumber: form.phoneNumber }),
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || 'Server error');
            toast({ title: 'Station Manager Created', description: `${form.managerName} can now log in immediately.` });
            resetForm();
            setIsCreateOpen(false);
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Creation Failed', description: err.message });
        } finally { setIsSaving(false); }
    };

    const handleInviteCreate = async () => {
        if (!resolvedAgencyId || !firestore) return;
        if (!form.managerName || !form.email || !form.stationName) {
            toast({ variant: 'destructive', title: 'Missing Fields', description: 'Fill in all required fields.' });
            return;
        }
        setIsSaving(true);
        try {
            await addDocumentNonBlocking(collection(firestore, 'agencyInvites'), {
                agencyId: resolvedAgencyId, agencyName: agency?.name || '',
                managerName: form.managerName, email: form.email,
                phoneNumber: form.phoneNumber, stationName: form.stationName,
                status: 'pending', createdAt: serverTimestamp(),
            });
            toast({ title: 'Invite Created', description: `Share the invite link with ${form.managerName}.` });
            resetForm();
            setIsCreateOpen(false);
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        } finally { setIsSaving(false); }
    };

    const handleCreate = () => createMode === 'direct' ? handleDirectCreate() : handleInviteCreate();

    const handleCopyLink = (inviteId: string) => {
        const link = `${window.location.origin}/signup/agency/join?invite=${inviteId}`;
        navigator.clipboard.writeText(link);
        setCopiedId(inviteId);
        setTimeout(() => setCopiedId(null), 3000);
        toast({ title: 'Link Copied', description: 'Share with the station manager.' });
    };

    const handleDeleteInvite = async (inviteId: string) => {
        if (!firestore) return;
        try {
            await deleteDoc(doc(firestore, 'agencyInvites', inviteId));
            toast({ title: 'Invite Revoked' });
        } catch (err: any) {
            toast({ variant: 'destructive', title: 'Error', description: err.message });
        }
    };

    if (isUserLoading || !resolvedAgencyId || isAgentsLoading || isInvitesLoading) return <LoadingSpinner />;

    const navLinks = [
        { icon: LayoutDashboard, label: 'Overview', href: '/agency/dashboard' },
        { icon: QrCode, label: 'Ticket Scanner', href: '/agency/scan' },
        { icon: Activity, label: 'Manage Missions', href: '/agency/trips' },
        { icon: Bus, label: 'Fleet Registry', href: '/agency/fleet' },
        { icon: MapPin, label: 'Stations', href: '/agency/stations', active: true },
        { icon: Settings, label: 'Configurations', href: '/agency/profile' },
    ];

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
                    {navLinks.map(item => (
                        <Link key={item.label} href={item.href} className={cn(
                            "w-full flex items-center gap-4 px-4 h-12 rounded-xl font-bold uppercase tracking-widest text-[10px] transition-all",
                            item.active ? "bg-primary text-white shadow-lg shadow-primary/20" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                        )}>
                            <item.icon size={16} /> {item.label}
                        </Link>
                    ))}
                </nav>
            </aside>

            <main className="flex-1 flex flex-col pb-32 overflow-x-hidden">
                <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/50 px-6 py-4 flex items-center justify-between gap-4 shadow-sm">
                    <div className="flex items-center gap-4">
                        <Button variant="ghost" size="icon" className="rounded-2xl size-11 bg-secondary/50 lg:hidden" onClick={() => router.back()}>
                            <ArrowLeft size={20} />
                        </Button>
                        <div>
                            <p className="text-[10px] font-black text-primary uppercase tracking-[0.2em]">{agency?.name || 'Agency'}</p>
                            <h1 className="text-xl font-black uppercase tracking-tighter leading-none">Station Network</h1>
                        </div>
                    </div>
                    <Button onClick={() => setIsCreateOpen(true)} className="rounded-2xl h-11 px-5 font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20 gap-2">
                        <Plus size={16} /> Add Station Manager
                    </Button>
                </header>

                <div className="p-6 space-y-8 max-w-4xl mx-auto w-full">

                    {/* Stats */}
                    <div className="grid grid-cols-3 gap-4">
                        {[
                            { label: 'Active Managers', value: stations.length, icon: UserCheck, color: 'text-emerald-500', bg: 'bg-emerald-500/10' },
                            { label: 'Pending Invites', value: pendingInvites.length, icon: Clock, color: 'text-amber-500', bg: 'bg-amber-500/10' },
                            { label: 'Accepted', value: acceptedInvites.length, icon: CheckCircle2, color: 'text-primary', bg: 'bg-primary/10' },
                        ].map(stat => (
                            <div key={stat.label} className="bg-card border border-border/50 rounded-[2rem] p-5 shadow-sm">
                                <div className={cn("size-10 rounded-2xl flex items-center justify-center mb-3", stat.bg)}>
                                    <stat.icon size={20} className={stat.color} />
                                </div>
                                <p className="text-2xl font-black">{stat.value}</p>
                                <p className="text-[8px] font-bold text-muted-foreground uppercase tracking-widest mt-0.5">{stat.label}</p>
                            </div>
                        ))}
                    </div>

                    {/* Active stations */}
                    {stations.length > 0 && (
                        <section>
                            <div className="flex items-center justify-between mb-4 px-1">
                                <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Active Stations</h2>
                                <Badge variant="outline" className="text-[8px] font-black text-emerald-500 border-emerald-500/20 bg-emerald-500/5">{stations.length} Online</Badge>
                            </div>
                            <div className="space-y-3">
                                {stations.map(station => {
                                    const managerName = station.name || station.displayName || station.managerName || '—';
                                    return (
                                        <div key={station.id} className="bg-card border border-border/50 rounded-[2rem] p-5 hover:border-primary/30 transition-all group">
                                            <div className="flex items-start gap-4 mb-4">
                                                <div className="size-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                                                    <MapPin size={22} className="text-primary" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="font-black text-base uppercase tracking-tighter truncate">{station.stationName || 'Unnamed Station'}</p>
                                                    <div className="flex items-center gap-2 mt-0.5">
                                                        <UserCheck size={11} className="text-emerald-500 shrink-0" />
                                                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest truncate">{managerName}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/30 font-black text-[8px] uppercase h-5">Active</Badge>
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="size-9 rounded-xl bg-secondary/50">
                                                                <MoreVertical size={14} />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end" className="w-52 rounded-2xl p-2">
                                                            <DropdownMenuItem asChild>
                                                                <Link href={`/agency/trips?stationId=${station.id}`} className="rounded-xl py-3 gap-3 font-bold text-xs uppercase cursor-pointer">
                                                                    <Bus size={14} className="text-primary" /> View Station Trips
                                                                </Link>
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 gap-2">
                                                {station.email && (
                                                    <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-secondary/50 border border-border/30">
                                                        <Mail size={11} className="text-primary shrink-0" />
                                                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest truncate">{station.email}</p>
                                                    </div>
                                                )}
                                                {station.phoneNumber && (
                                                    <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-secondary/50 border border-border/30">
                                                        <Phone size={11} className="text-primary shrink-0" />
                                                        <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest truncate">{station.phoneNumber}</p>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex gap-2 pt-3 mt-1 border-t border-border/30">
                                                <Link
                                                    href={`/agency/trips?stationId=${station.id}`}
                                                    className="flex-1 flex items-center justify-center gap-2 h-9 rounded-2xl bg-primary/10 border border-primary/20 text-primary text-[9px] font-black uppercase tracking-widest transition-all hover:bg-primary/20 active:scale-95"
                                                >
                                                    <Bus size={12} /> Station Trips
                                                </Link>
                                                <div className="flex items-center gap-2 flex-1 px-3 py-2 rounded-2xl bg-secondary/50 border border-border/50">
                                                    <Globe size={11} className="text-muted-foreground shrink-0" />
                                                    <p className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest truncate">{station.stationName || '—'}</p>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>
                    )}

                    {/* Pending invites */}
                    {pendingInvites.length > 0 && (
                        <section>
                            <div className="flex items-center justify-between mb-4 px-1">
                                <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-muted-foreground">Pending Invites</h2>
                                <Badge variant="outline" className="text-[8px] font-black text-amber-500 border-amber-500/20">{pendingInvites.length} Awaiting</Badge>
                            </div>
                            <div className="space-y-3">
                                {pendingInvites.map(invite => (
                                    <div key={invite.id} className="bg-card border border-border/50 rounded-[2rem] p-5">
                                        <div className="flex items-start gap-4 mb-4">
                                            <div className="size-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                                                <Clock size={20} className="text-amber-500" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-black text-sm uppercase tracking-tighter">{invite.managerName}</p>
                                                <div className="flex items-center gap-1.5 mt-0.5">
                                                    <MapPin size={10} className="text-primary" />
                                                    <p className="text-[10px] font-bold text-primary uppercase tracking-widest">{invite.stationName}</p>
                                                </div>
                                                <p className="text-[9px] text-muted-foreground uppercase tracking-widest mt-0.5 opacity-60">{invite.email}</p>
                                            </div>
                                            <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20 font-black text-[8px] uppercase h-5 shrink-0">Pending</Badge>
                                        </div>
                                        <div className="flex gap-2">
                                            <Button
                                                variant="outline"
                                                className="flex-1 h-10 rounded-2xl font-black text-[9px] uppercase tracking-widest gap-2 border-primary/20"
                                                onClick={() => handleCopyLink(invite.id)}
                                            >
                                                {copiedId === invite.id ? <CheckCircle2 size={13} className="text-emerald-500" /> : <Copy size={13} />}
                                                {copiedId === invite.id ? 'Copied!' : 'Copy Invite Link'}
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="icon"
                                                className="size-10 rounded-2xl border-destructive/20 text-destructive hover:bg-destructive hover:text-white"
                                                onClick={() => handleDeleteInvite(invite.id)}
                                            >
                                                <Trash2 size={14} />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Empty state */}
                    {stations.length === 0 && pendingInvites.length === 0 && (
                        <div className="py-40 text-center flex flex-col items-center gap-6 opacity-30 grayscale border-2 border-dashed border-border/50 rounded-[3rem]">
                            <Building2 size={64} />
                            <div className="space-y-2">
                                <h3 className="text-2xl font-black uppercase tracking-tighter">No Station Managers</h3>
                                <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest max-w-xs mx-auto leading-relaxed">
                                    Add station managers so they can operate independently from their locations.
                                </p>
                            </div>
                            <Button variant="outline" className="rounded-xl px-10 h-14 font-black uppercase tracking-widest text-[10px] border-border" onClick={() => setIsCreateOpen(true)}>
                                Add First Station
                            </Button>
                        </div>
                    )}

                    {/* Security note */}
                    <div className="p-5 rounded-[2rem] bg-secondary/30 border border-border/50 flex items-start gap-3">
                        <ShieldCheck size={16} className="text-emerald-500 mt-0.5 shrink-0" />
                        <p className="text-[9px] font-bold text-muted-foreground leading-relaxed uppercase tracking-wide">
                            <span className="text-foreground">Direct Create</span> — account is instantly active. Manager logs in with the credentials you set.{' '}
                            <span className="text-foreground">Invite Link</span> — manager receives a link and sets their own password.
                        </p>
                    </div>
                </div>
            </main>

            {/* Create dialog */}
            <Dialog open={isCreateOpen} onOpenChange={v => { setIsCreateOpen(v); if (!v) resetForm(); }}>
                <DialogContent className="rounded-[2.5rem] border-border/50 max-w-md mx-4 p-8">
                    <DialogHeader className="mb-4">
                        <DialogTitle className="font-black text-xl uppercase tracking-tighter">New Station Manager</DialogTitle>
                        <DialogDescription className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                            Choose how to onboard this manager.
                        </DialogDescription>
                    </DialogHeader>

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
                                    createMode === key ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
                                )}
                            >
                                <Icon size={12} /> {label}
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
                            <CheckCircle2 size={12} /> Account created server-side — immediately active.
                        </p>
                    )}
                    {createMode === 'invite' && (
                        <p className="text-[9px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-widest mt-3 flex items-center gap-2">
                            <Link2 size={12} /> A join link will be generated for the manager to complete signup.
                        </p>
                    )}

                    <div className="flex gap-3 mt-6">
                        <Button variant="outline" className="flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-[10px]" onClick={() => { setIsCreateOpen(false); resetForm(); }}>
                            Cancel
                        </Button>
                        <Button className="flex-1 h-12 rounded-2xl font-black uppercase tracking-widest text-[10px] shadow-xl shadow-primary/20" onClick={handleCreate} disabled={isSaving}>
                            {isSaving ? 'Creating…' : createMode === 'direct' ? 'Create Account' : 'Generate Invite'}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            <AgencyNav />
        </div>
    );
}
