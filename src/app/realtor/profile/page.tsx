'use client';

/** /realtor/profile — identity, contact visibility, rating, KYC (Phase: realtor panel). */
import * as React from 'react';
import Link from 'next/link';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { toE164 } from '@/lib/contact-links';

type Visibility = 'everyone' | 'inquiries' | 'hidden';

export default function RealtorProfilePage() {
  const { user } = useUser();
  const firestore = useFirestore();
  const ref = useMemoFirebase(() => (user && firestore ? doc(firestore, 'realtors', user.uid) : null), [user, firestore]);
  const { data: profile } = useDoc<Record<string, unknown>>(ref);
  const [agencyName, setAgencyName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [bio, setBio] = React.useState('');
  const [visibility, setVisibility] = React.useState<Visibility>('inquiries');
  const [rating, setRating] = React.useState<{ rated: boolean; avg: number; count: number }>({ rated: false, avg: 0, count: 0 });
  const [kyc, setKyc] = React.useState<string>('…');
  const [notice, setNotice] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!profile) return;
    setAgencyName(String(profile.agencyName ?? ''));
    setPhone(String(profile.phone ?? profile.phoneNumber ?? ''));
    setBio(String(profile.bio ?? ''));
    const v = String(profile.contactVisibility ?? 'inquiries');
    setVisibility(v === 'everyone' || v === 'hidden' ? v : 'inquiries');
  }, [profile]);

  React.useEffect(() => {
    if (!user) return;
    fetch(`/api/realtors/${user.uid}/rating`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setRating(j))
      .catch(() => {});
    user.getIdToken()
      .then((t) => fetch('/api/kyc/status', { headers: { Authorization: `Bearer ${t}` } }))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setKyc(String(j?.status ?? 'unknown')))
      .catch(() => setKyc('unknown'));
  }, [user]);

  const save = async () => {
    if (!ref) return;
    const e164 = toE164(phone);
    if (!e164) {
      setNotice('Phone must be E.164 (e.g. +237612345678).');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await updateDoc(ref, {
        agencyName: agencyName.trim(),
        phone: e164,
        bio: bio.trim(),
        contactVisibility: visibility,
        updatedAt: new Date().toISOString(),
      });
      setPhone(e164);
      setNotice('Profile saved ✓');
    } catch (e: unknown) {
      setNotice(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  };

  const input = 'h-12 w-full rounded-xl border border-border bg-background px-4 text-sm font-semibold';

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Profile</h1>
      {notice && <p role="status" className="mt-3 text-sm">{notice}</p>}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-3xl border border-border bg-card p-4">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">Rating</p>
          <p className="mt-1 text-xl font-black">{rating.rated ? `⭐ ${rating.avg.toFixed(1)} (${rating.count})` : 'Unrated'}</p>
        </div>
        <div className="rounded-3xl border border-border bg-card p-4">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">KYC</p>
          <p className="mt-1 text-xl font-black">{kyc}</p>
          {kyc !== 'VERIFIED' && (
            <Link href="/profile/verify" className="text-xs font-bold text-emerald-600 hover:underline">Verify →</Link>
          )}
        </div>
      </div>

      <div className="mt-4 rounded-3xl border border-border bg-card p-4 sm:p-6">
        <label className="block text-[11px] font-black uppercase tracking-widest text-muted-foreground" htmlFor="rp-agency">Agency name</label>
        <input id="rp-agency" value={agencyName} onChange={(e) => setAgencyName(e.target.value)} maxLength={80} className={`${input} mt-1`} />
        <label className="mt-4 block text-[11px] font-black uppercase tracking-widest text-muted-foreground" htmlFor="rp-phone">Business phone (E.164)</label>
        <input id="rp-phone" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" className={`${input} mt-1`} />
        <label className="mt-4 block text-[11px] font-black uppercase tracking-widest text-muted-foreground" htmlFor="rp-bio">Bio</label>
        <textarea id="rp-bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} rows={3} className={`${input} mt-1 h-auto py-3`} />
        <span className="mt-4 block text-[11px] font-black uppercase tracking-widest text-muted-foreground">Direct-contact visibility</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {(['everyone', 'inquiries', 'hidden'] as Visibility[]).map((v) => (
            <button key={v} onClick={() => setVisibility(v)} className={`h-11 rounded-xl px-4 text-xs font-bold uppercase ${visibility === v ? 'bg-emerald-600 text-white' : 'bg-muted text-muted-foreground'}`}>
              {v}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Hidden = inquiries only, no phone reveal.</p>
        <button onClick={save} disabled={busy} className="mt-4 inline-flex h-11 items-center rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white disabled:opacity-50">
          {busy ? 'Saving…' : 'Save profile'}
        </button>
      </div>
    </div>
  );
}
