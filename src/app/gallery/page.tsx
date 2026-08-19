import Image from 'next/image';

export const metadata = {
  title: 'EataLyft Gallery',
  description: 'See how EataLyft helps customers and partners move from request to completed service.',
};

const stories = [
  { title: 'From request to stay', before: 'A customer needs a dependable hotel booking.', after: 'A trusted property confirms the stay and the customer receives a clear travel experience.', image: '/images/services/hotel-stay.jpg' },
  { title: 'From request to fulfillment', before: 'A customer needs an item sourced and delivered clearly.', after: 'An Agent accepts the request, coordinates fulfillment, and confirms the hand-off.', image: '/images/services/agent-delivery.jpg' },
  { title: 'From repair to resolution', before: 'A household needs dependable technical support.', after: 'A verified Handyman completes the work and the customer confirms the result.', image: '/images/services/handyman-repair.jpg' },
];

export default function GalleryPage() {
  return (
    <section className="page-container py-16 md:py-24">
      <div className="mx-auto max-w-6xl space-y-10">
        <div className="max-w-3xl space-y-4"><p className="text-sm font-bold uppercase tracking-[0.24em] text-primary">Before + after</p><h1>Small operational improvements create better journeys.</h1><p className="text-lg text-muted-foreground">Explore the moments where EataLyft turns a fragmented request into a coordinated local service.</p></div>
        <div className="grid gap-6 md:grid-cols-3">{stories.map((story) => <article key={story.title} className="overflow-hidden rounded-3xl border bg-card shadow-sm"><div className="flex aspect-[4/3] items-center justify-center bg-muted p-8"><Image src={story.image} alt="" width={640} height={480} sizes="(max-width: 768px) 100vw, 33vw" className="max-h-full w-auto object-contain" /></div><div className="space-y-4 p-6"><h2 className="text-xl font-bold">{story.title}</h2><div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Before</p><p>{story.before}</p></div><div><p className="text-xs font-bold uppercase tracking-wider text-primary">After</p><p>{story.after}</p></div></div></article>)}</div>
      </div>
    </section>
  );
}
