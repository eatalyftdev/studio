import Link from 'next/link';

export const metadata = {
  title: 'About EataLyft',
  description: 'Learn how EataLyft connects customers, agencies, service professionals, Agents, and payment partners across Cameroon.',
};

export default function AboutPage() {
  return (
    <section className="page-container py-16 md:py-24">
      <div className="mx-auto max-w-4xl space-y-10">
        <div className="space-y-4">
          <p className="text-sm font-bold uppercase tracking-[0.24em] text-primary">Our story</p>
          <h1>Making essential services simpler in Cameroon.</h1>
          <p className="max-w-3xl text-lg text-muted-foreground">EataLyft brings bus booking, hotel stays, home services, Agent fulfillment, and secure XAF payments into one dependable local platform. We work with customers, agencies, hotels, technicians, caregivers, Agents, and payment partners to create more connected communities.</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[['Travel', 'Reliable bus booking and hotel stays for everyday journeys.'], ['Care', 'Trusted handyman, nanny, and home-service support.'], ['Fulfill', 'Agent operations and payments that help local partners serve more people.']].map(([title, text]) => <article key={title} className="rounded-2xl border bg-card p-6 shadow-sm"><h2 className="text-xl font-bold">{title}</h2><p className="mt-3 text-muted-foreground">{text}</p></article>)}
        </div>
        <div className="rounded-3xl bg-primary p-8 text-primary-foreground md:p-12"><h2 className="text-3xl font-bold">Built with local context</h2><p className="mt-4 max-w-2xl text-primary-foreground/80">Our service is designed around the realities of local movement, mobile money, partner operations, and community trust. We improve through feedback, safer processes, and transparent communication.</p><Link className="mt-6 inline-flex rounded-full bg-background px-5 py-3 font-bold text-foreground" href="/contact">Talk to the team</Link></div>
      </div>
    </section>
  );
}
