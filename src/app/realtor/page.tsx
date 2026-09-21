import Link from 'next/link';
import { buildMetadata } from '@/lib/seo-config';

export const metadata = buildMetadata('realtor_home');

const FEATURES = [
  { icon: '🏠', title: 'Listing Manager', desc: 'Publish verified listings with photos, prices in any currency, and instant moderation feedback.' },
  { icon: '💬', title: 'Inquiry Inbox', desc: 'Every inquiry lands instantly with push — reply in-thread and never lose a lead.' },
  { icon: '📅', title: 'Viewing Calendar', desc: 'Accept, reschedule, or decline viewings. Completed viewings unlock verified reviews.' },
  { icon: '✓', title: 'Verified Badge', desc: 'KYC-verified realtors show a Verified badge on every listing and contact card.' },
  { icon: '⭐', title: 'Real Ratings', desc: 'Only post-interaction reviews count. No fake ratings — your score is earned.' },
  { icon: '🔔', title: 'Instant Alerts', desc: 'New inquiries, viewings, approvals, and price-drop followers — realtime everywhere.' },
];

export default function RealtorLandingPage() {
  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#07120D] font-display text-white">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute right-0 top-0 size-[800px] rounded-full bg-emerald-600/5 blur-[120px]" />
        <div className="absolute bottom-0 left-0 size-[600px] rounded-full bg-teal-600/5 blur-[120px]" />
      </div>
      <header className="relative z-10 flex items-center justify-between border-b border-white/[0.05] bg-black/40 px-4 py-4 backdrop-blur-xl sm:px-8 sm:py-6">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-500 shadow-lg shadow-emerald-500/20">
            <span className="text-xl">🏠</span>
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-black uppercase italic leading-none tracking-widest">EataLyft</span>
            <span className="text-[10px] font-black uppercase italic tracking-[0.3em] text-emerald-400">Realty Pro</span>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/realtor/login" className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-black uppercase tracking-widest hover:bg-white/10 sm:px-6">
            Sign In
          </Link>
          <Link href="/signup" className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-black uppercase tracking-widest shadow-xl shadow-emerald-500/20 hover:bg-emerald-500 sm:px-6">
            Join
          </Link>
        </div>
      </header>
      <main className="relative z-10 flex flex-1 flex-col items-center px-4 py-12 text-center sm:px-6 sm:py-24">
        <div className="max-w-5xl space-y-8 sm:space-y-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-4 py-2 text-[10px] font-black uppercase tracking-[0.5em] text-emerald-400">
            <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
            Realtor Workspace
          </div>
          <h1 className="text-5xl font-black uppercase italic leading-[0.9] tracking-tighter sm:text-7xl md:text-8xl">
            List it.
            <span className="block bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent">Close it.</span>
          </h1>
          <p className="mx-auto max-w-2xl text-sm text-white/60 sm:text-base">
            Publish verified property listings, answer inquiries the second they arrive, host viewings,
            and build a rating buyers trust — on desktop and in your pocket.
          </p>
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/realtor/login" className="h-12 inline-flex w-full sm:w-auto items-center justify-center rounded-2xl bg-emerald-600 px-8 text-sm font-black uppercase tracking-widest shadow-xl shadow-emerald-500/20 hover:bg-emerald-500">
              Open workspace →
            </Link>
            <Link href="/listings" className="h-12 inline-flex w-full sm:w-auto items-center justify-center rounded-2xl border border-white/10 bg-white/5 px-8 text-sm font-black uppercase tracking-widest hover:bg-white/10">
              Browse listings
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-3 pt-6 text-left sm:grid-cols-2 lg:grid-cols-3 sm:gap-4">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-3xl border border-white/[0.06] bg-white/[0.02] p-5 sm:p-6">
                <div className="text-3xl" aria-hidden="true">{f.icon}</div>
                <h2 className="mt-3 text-sm font-black uppercase tracking-tight">{f.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-white/50">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
