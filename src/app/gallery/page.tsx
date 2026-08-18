import Image from 'next/image';

export const metadata = {
  title: 'EataLyft Gallery',
  description: 'See how EataLyft helps customers and partners move from request to completed service.',
};

const stories = [
  { title: 'From request to ride', before: 'A customer needs a dependable trip across town.', after: 'A driver accepts the request and the customer receives a clear trip experience.', image: '/eatalyft-car.png' },
  { title: 'From order to delivery', before: 'A restaurant needs more ways to reach customers.', after: 'A partner receives the order, coordinates pickup, and completes delivery.', image: '/eatalyft-bot.png' },
  { title: 'From parcel to destination', before: 'A sender needs visibility after handing over a package.', after: 'Tracking and support keep the delivery journey understandable.', image: '/logo.png' },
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
