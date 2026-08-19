import Link from 'next/link';
import { ArrowRight, Banknote, CheckCircle2, Globe2, LockKeyhole, RefreshCw, Send, ShieldCheck, Smartphone, Wallet, Zap } from 'lucide-react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export const metadata = {
  title: 'EataPay Payments | EataLyft',
  description: 'Learn how EataPay supports secure XAF payments, wallet transfers, local mobile-money gateways, and supported international payment corridors across EataLyft services.',
};

const PAYMENT_SERVICES = [
  { icon: Wallet, title: 'One EataPay wallet', text: 'Keep your EataLyft balance ready for bus tickets, hotel stays, home services, Agent fulfillment, and approved in-app purchases.' },
  { icon: Smartphone, title: 'Local payment gateways', text: 'Use supported MTN MoMo, Orange Money, and other integrated gateway options where the service and corridor are available.' },
  { icon: Send, title: 'Send and receive', text: 'Transfer value to supported EataLyft users and eligible destinations through verified wallet and payout flows.' },
  { icon: Globe2, title: 'Connected corridors', text: 'Our fintech layer is designed to connect payment gateways across supported corridors, with availability depending on country, provider, currency, and compliance rules.' },
];

const FLOW_STEPS = [
  { number: '01', title: 'Choose a service', text: 'Select a bus trip, hotel stay, handyman request, nanny-care service, or Agent fulfillment request.' },
  { number: '02', title: 'Review the amount', text: 'See the service price, applicable fee, discount, and final XAF total before you approve.' },
  { number: '03', title: 'Select how to pay', text: 'Use your EataPay wallet or an available mobile-money gateway such as MTN MoMo or Orange Money.' },
  { number: '04', title: 'Receive confirmation', text: 'Payment status is confirmed through the payment system and reflected in your receipt and service history.' },
];

const SAFETY_POINTS = [
  'Transactions use a unique reference for reconciliation and support.',
  'Payment states are tracked as pending, processing, successful, failed, or reversed.',
  'Wallet and gateway operations are handled server-side; client screens never decide final payment success.',
  'Fees and totals should be shown before confirmation so customers can make an informed choice.',
];

export default function PaymentsPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header compact />
      <main>
        <section className="relative overflow-hidden bg-foreground px-4 pb-20 pt-28 text-background md:px-8 md:pb-28 md:pt-36">
          <div className="pointer-events-none absolute -right-28 -top-28 size-[30rem] rounded-full bg-primary/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-40 left-1/4 size-[24rem] rounded-full bg-emerald-500/10 blur-3xl" />
          <div className="relative mx-auto grid max-w-7xl items-end gap-12 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="max-w-3xl">
              <Badge className="border-primary/30 bg-primary/15 px-4 py-2 text-[10px] font-black uppercase tracking-[0.28em] text-primary-foreground">EataPay fintech layer</Badge>
              <h1 className="mt-7 text-5xl font-black uppercase leading-[0.88] tracking-[-0.07em] md:text-8xl">Pay simply.<br /><span className="text-primary">Move confidently.</span></h1>
              <p className="mt-7 max-w-2xl text-base font-medium leading-relaxed text-background/65 md:text-xl">EataPay brings your EataLyft services, wallet activity, mobile-money gateways, and supported transfer flows into one clear payment experience.</p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Button asChild size="lg" className="h-14 rounded-2xl bg-primary px-7 font-black uppercase tracking-widest text-primary-foreground hover:bg-primary/90"><Link href="/user/login">Open EataPay <ArrowRight className="ml-2 size-4" /></Link></Button>
                <Button asChild size="lg" variant="outline" className="h-14 rounded-2xl border-background/20 bg-transparent px-7 font-black uppercase tracking-widest text-background hover:bg-background/10"><Link href="#how-it-works">How it works</Link></Button>
              </div>
            </div>
            <div className="rounded-[2rem] border border-background/10 bg-background/5 p-6 backdrop-blur md:p-8">
              <div className="flex items-center justify-between"><span className="text-[10px] font-black uppercase tracking-[0.24em] text-background/50">EataPay account</span><LockKeyhole className="size-5 text-primary" /></div>
              <div className="mt-10"><p className="text-xs font-bold uppercase tracking-widest text-background/50">Available balance</p><p className="mt-2 text-4xl font-black tracking-tight">XAF —</p><p className="mt-2 text-xs font-semibold text-background/45">Your live balance appears after sign-in.</p></div>
              <div className="mt-8 grid grid-cols-2 gap-3"><div className="rounded-2xl bg-background/10 p-4"><Banknote className="size-5 text-primary" /><p className="mt-4 text-xs font-black uppercase tracking-widest">XAF first</p></div><div className="rounded-2xl bg-background/10 p-4"><ShieldCheck className="size-5 text-emerald-400" /><p className="mt-4 text-xs font-black uppercase tracking-widest">Protected flow</p></div></div>
            </div>
          </div>
        </section>

        <section className="px-4 py-20 md:px-8 md:py-28">
          <div className="mx-auto max-w-7xl">
            <div className="max-w-2xl"><p className="text-xs font-black uppercase tracking-[0.28em] text-primary">More than a payment button</p><h2 className="mt-3 text-4xl font-black uppercase leading-none tracking-[-0.06em] md:text-6xl">A fintech layer for everyday services.</h2><p className="mt-5 text-base leading-relaxed text-muted-foreground md:text-lg">EataPay is the payment and wallet layer behind the EataLyft network. It helps customers pay for active services, track payment status, and use supported gateway connections without switching between disconnected flows.</p></div>
            <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-4">{PAYMENT_SERVICES.map(({ icon: Icon, title, text }) => <article key={title} className="rounded-3xl border border-border/60 bg-card p-6 shadow-sm"><div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon className="size-6" /></div><h3 className="mt-7 text-lg font-black uppercase tracking-tight">{title}</h3><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{text}</p></article>)}</div>
          </div>
        </section>

        <section id="how-it-works" className="bg-secondary/50 px-4 py-20 md:px-8 md:py-28">
          <div className="mx-auto max-w-7xl"><div className="flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="text-xs font-black uppercase tracking-[0.28em] text-primary">One clear flow</p><h2 className="mt-3 text-4xl font-black uppercase leading-none tracking-[-0.06em] md:text-6xl">From service to receipt.</h2></div><p className="max-w-md text-sm leading-relaxed text-muted-foreground">The exact options depend on the service, country, gateway, and account status. We show available choices before you confirm.</p></div><div className="mt-12 grid gap-4 md:grid-cols-4">{FLOW_STEPS.map(step => <div key={step.number} className="relative rounded-3xl border border-border/60 bg-background p-6"><span className="text-4xl font-black tracking-[-0.08em] text-primary/30">{step.number}</span><h3 className="mt-8 text-lg font-black uppercase tracking-tight">{step.title}</h3><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{step.text}</p></div>)}</div></div>
        </section>

        <section id="send-receive" className="px-4 py-20 md:px-8 md:py-28"><div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-center"><div><div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><RefreshCw className="size-7" /></div><h2 className="mt-6 text-4xl font-black uppercase leading-none tracking-[-0.06em] md:text-6xl">Send. Receive. Keep moving.</h2><p className="mt-5 text-base leading-relaxed text-muted-foreground md:text-lg">Where supported, EataPay can connect wallet-to-wallet transfers and direct mobile-money payout journeys to the wider payment network. Recipient details, fees, limits, confirmation, and status are shown before a transfer is completed.</p><Button asChild className="mt-8 h-13 rounded-2xl px-6 font-black uppercase tracking-widest"><Link href="/user/login">Sign in to use your wallet <ArrowRight className="ml-2 size-4" /></Link></Button></div><div className="rounded-[2rem] bg-foreground p-7 text-background md:p-10"><p className="text-xs font-black uppercase tracking-[0.24em] text-primary">Connected payment network</p><div className="mt-8 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl border border-background/10 bg-background/5 p-5"><Globe2 className="size-5 text-primary" /><h3 className="mt-5 font-black uppercase tracking-tight">Local to global ambition</h3><p className="mt-2 text-sm leading-relaxed text-background/60">Use supported local gateways today while EataPay expands payment corridors through approved providers and settlement partners.</p></div><div className="rounded-2xl border border-background/10 bg-background/5 p-5"><Zap className="size-5 text-amber-300" /><h3 className="mt-5 font-black uppercase tracking-tight">Fast when confirmed</h3><p className="mt-2 text-sm leading-relaxed text-background/60">A request can be instant, but final status is confirmed by the payment provider and reconciliation system.</p></div></div></div></div></section>

        <section className="bg-primary px-4 py-20 text-primary-foreground md:px-8 md:py-24"><div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[1fr_0.8fr] lg:items-center"><div><p className="text-xs font-black uppercase tracking-[0.28em] text-primary-foreground/70">Security and transparency</p><h2 className="mt-3 text-4xl font-black uppercase leading-none tracking-[-0.06em] md:text-6xl">Know what happens to your money.</h2><p className="mt-5 max-w-2xl text-base leading-relaxed text-primary-foreground/75 md:text-lg">EataPay is designed around clear totals, traceable references, server-side payment decisions, and visible status updates across the EataLyft service network.</p></div><div className="space-y-3">{SAFETY_POINTS.map(point => <div key={point} className="flex gap-3 rounded-2xl bg-primary-foreground/10 p-4"><CheckCircle2 className="mt-0.5 size-5 shrink-0" /><p className="text-sm font-semibold leading-relaxed">{point}</p></div>)}</div></div></section>

        <section className="px-4 py-20 text-center md:px-8 md:py-28"><div className="mx-auto max-w-3xl"><p className="text-xs font-black uppercase tracking-[0.28em] text-primary">Payment-ready services</p><h2 className="mt-3 text-4xl font-black uppercase leading-none tracking-[-0.06em] md:text-6xl">One account for the services you use.</h2><p className="mt-5 text-base leading-relaxed text-muted-foreground md:text-lg">Start with bus booking, hotel stays, handyman, nanny and care, Agent fulfillment, and EataPay wallet services in the focused EataLyft network.</p><div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row"><Button asChild size="lg" className="h-14 rounded-2xl px-7 font-black uppercase tracking-widest"><Link href="/services">Explore services <ArrowRight className="ml-2 size-4" /></Link></Button><Button asChild size="lg" variant="outline" className="h-14 rounded-2xl px-7 font-black uppercase tracking-widest"><Link href="/contact">Talk to support</Link></Button></div></div></section>
      </main>
      <Footer />
    </div>
  );
}
