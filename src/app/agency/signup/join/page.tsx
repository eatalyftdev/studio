'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Badge } from '@/components/ui/badge';
import {
    Building2, MapPin, Lock, ArrowRight, ShieldCheck, CheckCircle2,
    Eye, EyeOff, User, Activity, Bus, AlertTriangle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/loading-spinner';
import { PasswordRequirementsAlert } from '@/components/shadcn-space/alert/alert-01';

const formSchema = z.object({
    name: z.string().min(3, 'Full name is required'),
    password: z.string()
        .min(8, 'Password must be at least 8 characters.')
        .regex(/[a-z]/, 'Include a lowercase letter.')
        .regex(/[A-Z]/, 'Include an uppercase letter.')
        .regex(/[0-9]/, 'Include a number.'),
    confirmPassword: z.string(),
}).refine(d => d.password === d.confirmPassword, {
    message: "Passwords do not match",
    path: ['confirmPassword'],
});

type FormValues = z.infer<typeof formSchema>;

type InviteData = {
    id: string;
    agencyId: string;
    agencyName: string;
    managerName: string;
    email: string;
    phoneNumber?: string;
    stationName: string;
    status: 'pending' | 'accepted';
};

function JoinFlow() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const firestore = useFirestore();
    const { toast } = useToast();

    const inviteId = searchParams.get('invite');
    const [invite, setInvite] = useState<InviteData | null>(null);
    const [isLoadingInvite, setIsLoadingInvite] = useState(true);
    const [inviteError, setInviteError] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [isDone, setIsDone] = useState(false);

    const form = useForm<FormValues>({
        resolver: zodResolver(formSchema),
        defaultValues: { name: '', password: '', confirmPassword: '' },
    });

    useEffect(() => {
        if (!inviteId || !firestore) return;
        const fetchInvite = async () => {
            try {
                const snap = await getDoc(doc(firestore, 'agencyInvites', inviteId));
                if (!snap.exists()) {
                    setInviteError('This invite link is invalid or has expired.');
                } else {
                    const data = { ...(snap.data() as Omit<InviteData, 'id'>), id: snap.id };
                    if (data.status === 'accepted') {
                        setInviteError('This invite has already been used.');
                    } else {
                        setInvite(data);
                    }
                }
            } catch {
                setInviteError('Unable to verify invite. Please try again.');
            } finally {
                setIsLoadingInvite(false);
            }
        };
        fetchInvite();
    }, [inviteId, firestore]);

    const onSubmit = async (values: FormValues) => {
        if (!invite || !firestore) return;
        setIsLoading(true);
        try {
            const cred = await createUserWithEmailAndPassword(firebaseAuth, invite.email, values.password);
            await updateProfile(cred.user, { displayName: values.name });
            const userId = cred.user.uid;

            const batch = writeBatch(firestore);

            batch.set(doc(firestore, 'sub_agents', userId), {
                uid: userId,
                name: values.name,
                email: invite.email,
                phoneNumber: invite.phoneNumber || '',
                role: 'sub_agent',
                managedAgencyId: invite.agencyId,
                stationName: invite.stationName,
                createdAt: serverTimestamp(),
                isActive: true,
            });

            batch.set(doc(firestore, 'wallets', userId), {
                balance: 0,
                points: 0,
                currency: 'XAF',
                createdAt: serverTimestamp(),
            });

            batch.update(doc(firestore, 'agencyInvites', invite.id), {
                status: 'accepted',
                acceptedAt: serverTimestamp(),
                acceptedByUid: userId,
            });

            await batch.commit();
            setIsDone(true);
            setTimeout(() => router.push('/agency/dashboard'), 2500);
        } catch (err: any) {
            const msg = err.code === 'auth/email-already-in-use'
                ? 'This email is already registered. Try logging in.'
                : err.message;
            toast({ variant: 'destructive', title: 'Registration Failed', description: msg });
        } finally {
            setIsLoading(false);
        }
    };

    if (isLoadingInvite) return <LoadingSpinner />;

    if (isDone) {
        return (
            <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-6">
                <div className="text-center space-y-6">
                    <div className="size-24 rounded-full bg-emerald-500/20 border-2 border-emerald-500/40 flex items-center justify-center mx-auto">
                        <CheckCircle2 size={48} className="text-emerald-500" />
                    </div>
                    <h2 className="text-3xl font-black text-white uppercase tracking-tighter">Account Active</h2>
                    <p className="text-sm text-white/60 font-bold uppercase tracking-widest">Redirecting to your dashboard…</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#0a0a0a] text-white font-display flex flex-col items-center justify-center p-6">
            <div className="w-full max-w-md space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="text-center space-y-3">
                    <div className="size-16 bg-primary rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/40 mx-auto">
                        <span className="text-white font-black italic text-3xl">E</span>
                    </div>
                    <h1 className="text-3xl font-black uppercase tracking-tighter">Station Manager Setup</h1>
                    <p className="text-white/50 text-xs font-bold uppercase tracking-widest">Complete your account to get started</p>
                </div>

                {inviteError ? (
                    <div className="p-6 rounded-[2rem] bg-destructive/10 border border-destructive/20 text-center space-y-3">
                        <AlertTriangle size={32} className="text-destructive mx-auto" />
                        <p className="font-black text-sm uppercase tracking-tighter text-destructive">{inviteError}</p>
                        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">Contact your agency manager for a new invite link.</p>
                    </div>
                ) : invite ? (
                    <>
                        <div className="p-6 rounded-[2.5rem] bg-white/5 border border-white/10 space-y-4">
                            <p className="text-[9px] font-black uppercase tracking-[0.3em] text-white/40">Your Assignment</p>
                            <div className="space-y-3">
                                <div className="flex items-center gap-3">
                                    <Building2 size={16} className="text-primary" />
                                    <div>
                                        <p className="text-[9px] font-bold uppercase tracking-widest text-white/40">Agency</p>
                                        <p className="font-black text-sm">{invite.agencyName}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <MapPin size={16} className="text-primary" />
                                    <div>
                                        <p className="text-[9px] font-bold uppercase tracking-widest text-white/40">Your Station</p>
                                        <p className="font-black text-sm">{invite.stationName}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <ShieldCheck size={16} className="text-emerald-500" />
                                    <div>
                                        <p className="text-[9px] font-bold uppercase tracking-widest text-white/40">Role</p>
                                        <p className="font-black text-sm">Station Sub-Manager</p>
                                    </div>
                                </div>
                            </div>
                            <div className="pt-3 border-t border-white/10 flex items-center gap-2">
                                <p className="text-[9px] font-bold uppercase tracking-widest text-white/40">Login Email:</p>
                                <Badge variant="secondary" className="font-bold text-[10px] bg-white/10 text-white border-none">{invite.email}</Badge>
                            </div>
                        </div>

                        <Form {...form}>
                            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                                <FormField control={form.control} name="name" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[9px] font-black uppercase tracking-widest text-white/60">Your Full Name</FormLabel>
                                        <FormControl>
                                            <div className="relative">
                                                <User size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" />
                                                <Input {...field} placeholder="Jean Dupont" className="pl-10 h-14 rounded-2xl bg-white/5 border-white/10 text-white placeholder:text-white/20 font-bold" />
                                            </div>
                                        </FormControl>
                                        <FormMessage className="text-[10px] font-bold" />
                                    </FormItem>
                                )} />

                                <FormField control={form.control} name="password" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[9px] font-black uppercase tracking-widest text-white/60">Create Password</FormLabel>
                                        <FormControl>
                                            <div className="relative">
                                                <Lock size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" />
                                                <Input {...field} type={showPassword ? 'text' : 'password'} placeholder="Min 8 characters" className="pl-10 pr-12 h-14 rounded-2xl bg-white/5 border-white/10 text-white placeholder:text-white/20 font-bold" />
                                                <button type="button" onClick={() => setShowPassword(v => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40">
                                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                                </button>
                                            </div>
                                        </FormControl>
                                        <FormMessage className="text-[10px] font-bold" />
                                    </FormItem>
                                )} />

                                <FormField control={form.control} name="confirmPassword" render={({ field }) => (
                                    <FormItem>
                                        <FormLabel className="text-[9px] font-black uppercase tracking-widest text-white/60">Confirm Password</FormLabel>
                                        <FormControl>
                                            <div className="relative">
                                                <Lock size={14} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" />
                                                <Input {...field} type="password" placeholder="Repeat password" className="pl-10 h-14 rounded-2xl bg-white/5 border-white/10 text-white placeholder:text-white/20 font-bold" />
                                            </div>
                                        </FormControl>
                                        <FormMessage className="text-[10px] font-bold" />
                                    </FormItem>
                                )} />

                                {form.watch('password') && (
                                    <PasswordRequirementsAlert
                                        password={form.watch('password')}
                                        confirmPassword={form.watch('confirmPassword')}
                                        showConfirmMatch
                                        className="border-white/10 bg-white/5 text-white"
                                    />
                                )}

                                <Button
                                    type="submit"
                                    disabled={isLoading}
                                    className="w-full h-16 rounded-[1.5rem] bg-primary text-white font-black uppercase tracking-widest text-sm shadow-2xl shadow-primary/40 gap-3 mt-2"
                                >
                                    {isLoading ? 'Setting up account…' : (
                                        <><span>Activate Account</span><ArrowRight size={20} /></>
                                    )}
                                </Button>
                            </form>
                        </Form>
                    </>
                ) : null}
            </div>
        </div>
    );
}

export default function JoinPage() {
    return (
        <Suspense fallback={<LoadingSpinner />}>
            <JoinFlow />
        </Suspense>
    );
}
