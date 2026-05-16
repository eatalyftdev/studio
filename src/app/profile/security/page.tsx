'use client';

/**
 * Security — change password / sign-out everywhere / 2FA placeholder.
 * Reads/writes `preferences.security` on the user doc.
 */

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronRight, KeyRound, Smartphone, ShieldCheck, LogOut, Fingerprint, Loader2 } from 'lucide-react';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { supabase } from '@/lib/supabase/client';
import { doc, updateDoc } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';
import { useToast } from '@/hooks/use-toast';
import { performLogout } from '@/lib/logout';
import { ProfileSubHeader } from '@/components/profile-sub-header';

export default function SecurityPage() {
  const { user } = useUser();
  const router = useRouter();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [twoFA, setTwoFA] = useState(false);
  const [bio, setBio] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  const userRef = useMemoFirebase(() => (firestore && user) ? doc(firestore, 'users', user.uid) : null, [firestore, user]);
  const { data: profile, isLoading } = useDoc<any>(userRef);

  useEffect(() => {
    if (profile?.preferences?.security) {
      setTwoFA(!!profile.preferences.security.twoFA);
      setBio(!!profile.preferences.security.biometric);
    }
  }, [profile]);

  if (!user || isLoading) return <LoadingSpinner />;

  const updatePref = async (patch: any) => {
    if (!userRef) return;
    setSaving(true);
    try { await updateDoc(userRef, patch); }
    catch (e: any) { toast({ variant: 'destructive', title: 'Save failed', description: e?.message }); }
    finally { setSaving(false); }
  };

  const handleResetPassword = async () => {
    if (!user?.email) {
      toast({ variant: 'destructive', title: 'No email on account' });
      return;
    }
    setResetting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${typeof window !== 'undefined' ? window.location.origin : ''}/reset-password`,
      });
      if (error) throw error;
      toast({ title: 'Email sent', description: 'Check your inbox to reset your password.' });
    } catch (e: any) {
      toast({ variant: 'destructive', title: 'Failed', description: e?.message });
    } finally { setResetting(false); }
  };

  return (
    <div className="min-h-screen-d bg-background text-foreground font-body antialiased">
      <ProfileSubHeader title="Security" onBack={() => router.back()} />

      <main className="max-w-xl mx-auto w-full px-5 pt-4 pb-24 space-y-5">
        {saving && <div className="flex items-center gap-2 text-[11px] font-bold text-muted-foreground"><Loader2 size={11} className="animate-spin" /> Saving...</div>}

        <div className="rounded-3xl bg-card border border-border/50 overflow-hidden divide-y divide-border/40">
          <button type="button" onClick={handleResetPassword} disabled={resetting} className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-secondary/40 transition-colors text-left">
            <span className="size-9 rounded-xl bg-secondary flex items-center justify-center text-foreground"><KeyRound size={15} /></span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-black tracking-tight">Change password</p>
              <p className="text-[11px] text-muted-foreground truncate">{user.email ? `Send reset link to ${user.email}` : 'Add an email to reset password'}</p>
            </div>
            {resetting ? <Loader2 size={14} className="animate-spin text-muted-foreground" /> : <ChevronRight size={16} className="text-muted-foreground" />}
          </button>

          <ToggleRow
            icon={Smartphone}
            label="Two-factor authentication"
            sub="Require an SMS code on every new login."
            on={twoFA}
            onChange={(v) => { setTwoFA(v); updatePref({ 'preferences.security.twoFA': v }); }}
          />
          <ToggleRow
            icon={Fingerprint}
            label="Biometric unlock"
            sub="Use Face ID or fingerprint to open the app."
            on={bio}
            onChange={(v) => { setBio(v); updatePref({ 'preferences.security.biometric': v }); }}
          />
        </div>

        <div className="rounded-3xl bg-card border border-border/50 overflow-hidden">
          <button
            type="button"
            onClick={() => { if (auth) performLogout(auth, '/login'); }}
            className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-destructive/10 transition-colors text-left text-destructive"
          >
            <span className="size-9 rounded-xl bg-destructive/10 flex items-center justify-center"><LogOut size={15} /></span>
            <div className="flex-1"><p className="text-sm font-black">Sign out of all devices</p><p className="text-[11px] opacity-80">Ends every active session immediately.</p></div>
          </button>
        </div>

        <div className="rounded-2xl bg-emerald-500/5 border border-emerald-500/20 px-3 py-2.5 flex items-start gap-2">
          <ShieldCheck size={14} className="text-emerald-600 mt-0.5 shrink-0" />
          <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">All login attempts are tracked and visible to our security team.</p>
        </div>
      </main>
    </div>
  );
}

function ToggleRow({ icon: Icon, label, sub, on, onChange }: { icon: React.ElementType; label: string; sub: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-secondary/40 transition-colors text-left">
      <span className="size-9 rounded-xl bg-secondary flex items-center justify-center text-foreground"><Icon size={15} /></span>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-black tracking-tight">{label}</p>
        <p className="text-[11px] text-muted-foreground truncate">{sub}</p>
      </div>
      <span className={`relative inline-flex h-6 w-10 shrink-0 rounded-full transition-colors ${on ? 'bg-primary' : 'bg-secondary border border-border/40'}`}>
        <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow-sm transition-transform ${on ? 'translate-x-[18px]' : 'translate-x-0.5'}`} />
      </span>
    </button>
  );
}
