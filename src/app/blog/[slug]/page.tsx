import type { Metadata } from 'next';
import { getDb } from '@/ai/firebase';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { format } from 'date-fns';
import { ArrowLeft, Clock, User, Tag, Share2, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export const revalidate = 60;

const withTimeout = <T,>(promise: Promise<T>, ms = 4000): Promise<T | null> =>
  Promise.race([promise, new Promise<null>(r => setTimeout(() => r(null), ms))]);

async function getPost(slug: string) {
  try {
    const db = getDb();
    if (!db) return null;
    const bySlugSnap = await withTimeout(
      db.collection('blog_posts').where('slug', '==', slug).limit(1).get()
    );
    if (bySlugSnap && !bySlugSnap.empty) {
      const d = bySlugSnap.docs[0];
      return { id: d.id, ...(d.data() as any) };
    }
    const byIdDoc = await withTimeout(db.collection('blog_posts').doc(slug).get());
    if (byIdDoc && byIdDoc.exists) {
      return { id: byIdDoc.id, ...(byIdDoc.data() as any) };
    }
    return null;
  } catch {
    return null;
  }
}

async function getRelatedPosts(currentId: string, category?: string) {
  try {
    const db = getDb();
    if (!db) return [];
    const snap = await withTimeout(
      db.collection('blog_posts').orderBy('publishedAt', 'desc').limit(4).get()
    );
    if (!snap) return [];
    return snap.docs
      .map((d: any) => ({ id: d.id, ...(d.data() as any) }))
      .filter((p: any) => p.id !== currentId && p.id !== '_init')
      .slice(0, 3);
  } catch {
    return [];
  }
}

type PageParams = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: PageParams }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPost(slug);
  // Must 404 from metadata, not only from the page body. Next streams metadata
  // first, so relying on the page alone commits a 200 before notFound() throws.
  if (!post) notFound();
  const title = `${post.title} — EataLyft Blog`;
  const description = post.excerpt || post.metaDescription || `Read "${post.title}" on the EataLyft Blog.`;
  const image = post.imageUrl || 'https://eatalyft.cm/opengraph-image';
  const url = `https://eatalyft.cm/blog/${slug}`;
  return {
    title: { absolute: title },
    description,
    keywords: post.tags || ['EataLyft', 'Cameroon', 'ride booking', 'food delivery'],
    openGraph: {
      title,
      description,
      type: 'article',
      publishedTime: post.publishedAt?.toDate?.()?.toISOString?.(),
      authors: [post.author || 'EataLyft Team'],
      images: [{ url: image, width: 1200, height: 630, alt: post.title }],
      siteName: 'EataLyft',
      locale: 'en_CM',
      url,
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
    alternates: { canonical: url },
    robots: { index: true, follow: true },
  };
}

export default async function BlogPostPage({ params }: { params: PageParams }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (!post) notFound();
  const related = await getRelatedPosts(post.id, post.category);
  const publishDate = post.publishedAt?.toDate?.() || new Date();
  const readingTime = Math.max(1, Math.ceil((post.content?.split(' ').length || 0) / 200));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt,
    image: post.imageUrl,
    author: { '@type': 'Person', name: post.author || 'EataLyft Team' },
    publisher: {
      '@type': 'Organization',
      name: 'EataLyft Technologies Ltd',
      logo: { '@type': 'ImageObject', url: 'https://eatalyft.cm/logo.png' },
    },
    datePublished: publishDate.toISOString(),
    dateModified: post.updatedAt?.toDate?.()?.toISOString?.() || publishDate.toISOString(),
    mainEntityOfPage: { '@type': 'WebPage', '@id': `https://eatalyft.cm/blog/${slug}` },
  };

  const paragraphs = (post.content || '').split('\n').filter(Boolean);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="min-h-screen bg-background">
        <nav className="border-b border-border/50 bg-background/80 backdrop-blur-xl sticky top-0 z-40">
          <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
            <Link href="/blog" className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft size={16} /> Blog
            </Link>
            <Link href="/" className="text-lg font-black uppercase tracking-tighter text-primary">EataLyft</Link>
            <div className="flex items-center gap-2">
              <Link href="/services/ride-service" className="hidden sm:block text-[10px] font-black uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors">Book a Ride</Link>
            </div>
          </div>
        </nav>

        <article className="max-w-4xl mx-auto px-4 py-12">
          <header className="mb-12">
            {post.category && (
              <Badge className="mb-6 bg-primary/10 text-primary border-primary/20 font-black text-[10px] uppercase tracking-widest px-4 py-1.5">
                {post.category}
              </Badge>
            )}
            <h1 className="text-4xl sm:text-5xl font-black uppercase tracking-tighter leading-[0.95] mb-6">
              {post.title}
            </h1>
            {post.excerpt && (
              <p className="text-lg text-muted-foreground leading-relaxed mb-8 font-medium max-w-2xl">
                {post.excerpt}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-6 text-sm text-muted-foreground border-y border-border/50 py-6">
              <div className="flex items-center gap-2">
                <div className="size-9 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                  <User size={16} />
                </div>
                <div>
                  <p className="text-xs font-black uppercase tracking-widest text-foreground">{post.author || 'EataLyft Team'}</p>
                  <p className="text-[10px] uppercase font-bold opacity-50">Author</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Clock size={14} />
                <span className="text-[10px] font-black uppercase tracking-widest">{readingTime} min read</span>
              </div>
              <div className="text-[10px] font-black uppercase tracking-widest opacity-60">
                {format(publishDate, 'MMMM d, yyyy')}
              </div>
              {post.tags && post.tags.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <Tag size={12} className="opacity-50" />
                  {post.tags.slice(0, 3).map((tag: string) => (
                    <span key={tag} className="text-[9px] font-black uppercase tracking-widest bg-secondary px-2 py-0.5 rounded-md">{tag}</span>
                  ))}
                </div>
              )}
            </div>
          </header>

          {post.imageUrl && (
            <div className="relative aspect-video w-full rounded-[2rem] overflow-hidden mb-12 shadow-2xl border border-border/30">
              <Image src={post.imageUrl} alt={post.title} fill className="object-cover" priority />
            </div>
          )}

          <div className="prose prose-lg max-w-none">
            {paragraphs.map((para: string, i: number) => (
              <p key={i} className="mb-6 text-foreground/80 leading-[1.85] text-base sm:text-lg font-medium">{para}</p>
            ))}
          </div>

          <div className="mt-16 pt-8 border-t border-border/50">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-muted-foreground">Share:</span>
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(`https://eatalyft.cm/blog/${slug}`)}`}
                target="_blank" rel="noopener noreferrer"
                className="h-9 px-4 rounded-xl bg-secondary text-foreground text-[10px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all flex items-center gap-2"
              >
                <Share2 size={12} /> Twitter
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(`https://eatalyft.cm/blog/${slug}`)}`}
                target="_blank" rel="noopener noreferrer"
                className="h-9 px-4 rounded-xl bg-secondary text-foreground text-[10px] font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all flex items-center gap-2"
              >
                <Share2 size={12} /> Facebook
              </a>
            </div>
          </div>

          <div className="mt-16 p-8 rounded-[2.5rem] bg-primary text-white text-center space-y-4">
            <p className="text-[10px] font-black uppercase tracking-[0.3em] opacity-70">Ready to Move?</p>
            <h3 className="text-3xl font-black uppercase tracking-tighter">Book Your Ride Today</h3>
            <p className="text-sm text-white/70 font-medium max-w-md mx-auto">EataLyft connects you to rides, food, parcels and more — all across Cameroon.</p>
            <div className="flex flex-wrap gap-3 justify-center pt-2">
              <Button asChild className="bg-white text-primary hover:bg-white/90 font-black uppercase tracking-widest text-[10px] h-12 px-8 rounded-xl shadow-xl">
                <Link href="/services/ride-service">Book a Ride</Link>
              </Button>
              <Button asChild variant="outline" className="border-white/30 text-white hover:bg-white/10 font-black uppercase tracking-widest text-[10px] h-12 px-8 rounded-xl">
                <Link href="/services/food-service">Order Food</Link>
              </Button>
            </div>
          </div>
        </article>

        {related.length > 0 && (
          <section className="max-w-4xl mx-auto px-4 pb-20">
            <h2 className="text-xl font-black uppercase tracking-tighter mb-8 border-t border-border/50 pt-8">More Articles</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {related.map((rel: any) => (
                <Link key={rel.id} href={`/blog/${rel.slug || rel.id}`} className="group block">
                  <div className="aspect-video relative rounded-2xl overflow-hidden mb-4 bg-secondary">
                    {rel.imageUrl && <Image src={rel.imageUrl} alt={rel.title} fill className="object-cover group-hover:scale-105 transition-transform duration-500" />}
                  </div>
                  <p className="font-black text-sm uppercase tracking-tight leading-tight group-hover:text-primary transition-colors line-clamp-2">{rel.title}</p>
                  <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mt-2 flex items-center gap-1 group-hover:text-primary transition-colors">
                    Read <ChevronRight size={10} />
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
