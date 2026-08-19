import Link from 'next/link';
import { Gamepad2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GAMES_REWARDS_ENABLED, GAMES_SAFETY_RULES } from '@/lib/games-policy';

export const metadata = {
  title: 'Games & Rewards | EataLyft',
  description: 'EataLyft loyalty and engagement rewards, designed without wagering or cash-out mechanics.',
};

export default function GamesPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-16 md:px-8 md:py-24">
      <div className="mx-auto max-w-3xl space-y-8 text-center">
        <div className="mx-auto flex size-20 items-center justify-center rounded-3xl bg-violet-500/10 text-violet-600"><Gamepad2 size={38} /></div>
        <div><p className="text-xs font-black uppercase tracking-[0.24em] text-violet-600">Loyalty and engagement</p><h1 className="mt-3 text-4xl font-black uppercase tracking-tight">Games & Rewards</h1><p className="mx-auto mt-4 max-w-2xl text-lg text-muted-foreground">This section is reserved for free-to-play points, streaks, and service rewards. It is not a gambling product.</p></div>
        <section className="rounded-3xl border bg-card p-6 text-left shadow-sm md:p-8"><div className="flex items-center gap-3"><ShieldCheck className="text-emerald-600" /><h2 className="text-xl font-black">Safety rules</h2></div><ul className="mt-5 space-y-3 text-sm text-muted-foreground">{GAMES_SAFETY_RULES.map(rule => <li key={rule} className="rounded-xl bg-secondary/50 p-3">{rule}</li>)}</ul></section>
        {!GAMES_REWARDS_ENABLED && <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-sm font-semibold text-amber-800 dark:text-amber-200">Games and rewards are not active yet. No points, spins, purchases, or redemptions are currently processed.</div>}
        <Button asChild variant="outline"><Link href="/">Return home</Link></Button>
      </div>
    </main>
  );
}
