'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { format } from 'date-fns';
import { Search, ArrowRight, Clock, User, ChevronRight, Rss } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, where } from 'firebase/firestore';
import LoadingSpinner from '@/components/loading-spinner';

type BlogPost = {
  id: string;
  title: string;
  excerpt: string;
  content: string;
  author: string;
  imageUrl: string;
  category?: string;
  tags?: string[];
  slug?: string;
  status?: string;
  publishedAt: any;
};

const CATEGORIES = ['All', 'Travel', 'EatPay', 'Hotels', 'Realty', 'Earning', 'News', 'Tips', 'Guide', 'Announcement'];

function BlogCard({ post, featured = false }: { post: BlogPost; featured?: boolean }) {
  const href = `/blog/${post.slug || post.id}`;
  const date = post.publishedAt?.toDate?.() || (typeof post.publishedAt === 'string' ? new Date(post.publishedAt) : new Date());
  const readTime = Math.max(1, Math.ceil((post.content?.split(' ').length || 0) / 200));

  if (featured) {
    return (
      <Link href={href} className="group block col-span-full">
        <div className="relative rounded-[2.5rem] overflow-hidden bg-foreground" style={{ aspectRatio: '21/9' }}>
          {post.imageUrl ? (
            <Image
              src={post.imageUrl}
              alt={post.title}
              fill
              
              className="object-cover opacity-60 group-hover:opacity-70 group-hover:scale-105 transition-all duration-700"
              priority
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-primary/60 to-primary/20" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 p-8 sm:p-12">
            <div className="flex items-center gap-3 mb-4">
              {post.category && (
                <Badge className="bg-primary text-white border-0 font-black text-[10px] uppercase tracking-widest px-3">
                  {post.category}
                </Badge>
              )}
              <span className="text-white/60 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                <Clock size={10} /> {readTime} min read
              </span>
            </div>
            <h2 className="text-3xl sm:text-5xl font-black uppercase tracking-tighter leading-[0.95] text-white mb-4 max-w-3xl">
              {post.title}
            </h2>
            <p className="text-white/70 font-medium max-w-2xl line-clamp-2 mb-6 text-sm sm:text-base">{post.excerpt}</p>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-white/60">
                <div className="size-6 rounded-full bg-white/20 flex items-center justify-center">
                  <User size={11} />
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest">{post.author || 'EataLyft Team'}</span>
              </div>
              <span className="text-white/40 text-[10px] font-black uppercase tracking-widest">
                {format(date, 'MMM d, yyyy')}
              </span>
              <span className="ml-auto flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-white bg-white/10 hover:bg-primary px-5 py-2.5 rounded-xl transition-all">
                Read Article <ArrowRight size={12} />
              </span>
            </div>
          </div>
        </div>
      </Link>
    );
  }

  return (
    <Link href={href} className="group block h-full">
      <article className="h-full rounded-[2rem] border border-border/50 bg-card overflow-hidden hover:border-primary/30 hover:shadow-xl hover:shadow-primary/5 transition-all duration-500 flex flex-col">
        <div className="relative aspect-video overflow-hidden bg-secondary flex-shrink-0">
          {post.imageUrl ? (
            <Image
              src={post.imageUrl}
              alt={post.title}
              fill
              
              className="object-cover group-hover:scale-105 transition-transform duration-700"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
              <span className="text-primary font-black text-4xl opacity-30">{post.title?.charAt(0)}</span>
            </div>
          )}
          {post.category && (
            <div className="absolute top-4 left-4">
              <Badge className="bg-black/70 backdrop-blur text-white border-0 font-black text-[9px] uppercase tracking-widest">
                {post.category}
              </Badge>
            </div>
          )}
        </div>
        <div className="p-6 flex flex-col flex-1">
          <div className="flex items-center gap-3 mb-4">
            <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1">
              <Clock size={9} /> {readTime} min
            </span>
            <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
              {format(date, 'MMM d, yyyy')}
            </span>
          </div>
          <h3 className="text-lg font-black uppercase tracking-tight leading-tight mb-3 group-hover:text-primary transition-colors line-clamp-2">
            {post.title}
          </h3>
          <p className="text-sm text-muted-foreground line-clamp-2 leading-relaxed font-medium flex-1 mb-4">
            {post.excerpt}
          </p>
          <div className="flex items-center justify-between mt-auto pt-4 border-t border-border/30">
            <div className="flex items-center gap-2">
              <div className="size-6 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <User size={10} />
              </div>
              <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground truncate max-w-[80px]">
                {post.author || 'EataLyft'}
              </span>
            </div>
            <span className="flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-primary">
              Read <ChevronRight size={10} />
            </span>
          </div>
        </div>
      </article>
    </Link>
  );
}

export default function BlogClientPage() {
  const firestore = useFirestore();
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');

  const blogQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(
      collection(firestore, 'blog_posts'),
      orderBy('publishedAt', 'desc')
    );
  }, [firestore]);

  const { data: allPosts, isLoading } = useCollection<BlogPost>(blogQuery);

  const posts = useMemo(() =>
    (allPosts || []).filter(p => p.id !== '_init' && p.status !== 'draft'),
    [allPosts]
  );

  const filtered = useMemo(() => {
    if (!posts?.length) return [];
    return posts.filter(post => {
      const matchSearch =
        !search ||
        post.title?.toLowerCase().includes(search.toLowerCase()) ||
        post.excerpt?.toLowerCase().includes(search.toLowerCase()) ||
        post.author?.toLowerCase().includes(search.toLowerCase());
      const matchCategory =
        activeCategory === 'All' ||
        post.category?.toLowerCase() === activeCategory.toLowerCase();
      return matchSearch && matchCategory;
    });
  }, [posts, search, activeCategory]);

  const featured = filtered[0];
  const grid = filtered.slice(1);

  return (
    <div className="min-h-screen bg-background">
      <nav className="border-b border-border/50 bg-background/80 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="text-lg font-black uppercase tracking-tighter text-primary">EataLyft</Link>
          <div className="hidden sm:flex items-center gap-6 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            <Link href="/services/ride-service" className="hover:text-foreground transition-colors">Rides</Link>
            <Link href="/services/food-service" className="hover:text-foreground transition-colors">Food</Link>
            <Link href="/services/parcel-service" className="hover:text-foreground transition-colors">Parcel</Link>
          </div>
          <Button asChild size="sm" className="h-9 px-5 font-black uppercase tracking-widest text-[10px] rounded-xl">
            <Link href="/user/login">Get Started</Link>
          </Button>
        </div>
      </nav>

      <header className="max-w-7xl mx-auto px-4 pt-16 pb-10">
        <div className="text-center space-y-4 mb-12">
          <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-[0.3em]">
            <Rss size={12} /> EataLyft Blog
          </div>
          <h1 className="text-5xl sm:text-7xl font-black uppercase tracking-tighter leading-[0.9]">
            Moves. Meals.<br />
            <span className="text-primary">Money.</span>
          </h1>
          <p className="text-muted-foreground font-medium max-w-lg mx-auto text-base sm:text-lg leading-relaxed">
            Guides, tips, and stories from Cameroon's #1 mobility super-app.
          </p>
        </div>

        <div className="max-w-2xl mx-auto relative mb-10">
          <Search size={16} className="absolute left-5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search articles..."
            className="h-14 pl-12 pr-6 rounded-2xl bg-secondary/50 border-none font-medium text-base shadow-inner focus-visible:ring-primary/30"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 justify-center flex-wrap">
          {CATEGORIES.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={cn(
                'whitespace-nowrap h-10 px-5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all flex-shrink-0',
                activeCategory === cat
                  ? 'bg-primary text-white shadow-lg shadow-primary/20'
                  : 'bg-secondary text-muted-foreground hover:bg-secondary/80 hover:text-foreground'
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 pb-20">
        {isLoading ? (
          <div className="py-32 flex justify-center">
            <LoadingSpinner />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-32">
            <p className="text-6xl mb-6 opacity-20">📝</p>
            <h3 className="text-2xl font-black uppercase tracking-tighter">
              {posts.length === 0 ? 'No articles published yet' : 'No articles found'}
            </h3>
            <p className="text-muted-foreground mt-2 font-medium">
              {posts.length === 0
                ? 'Check back soon — great content is coming!'
                : 'Try a different search or category.'}
            </p>
            {posts.length > 0 && (
              <Button onClick={() => { setSearch(''); setActiveCategory('All'); }} variant="outline" className="mt-6 font-black uppercase tracking-widest text-[10px] h-11 px-6 rounded-xl">
                Clear Filters
              </Button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {featured && <BlogCard post={featured} featured />}
            {grid.map(post => (
              <BlogCard key={post.id} post={post} />
            ))}
          </div>
        )}

        <div className="mt-20 rounded-[3rem] bg-foreground text-background p-12 text-center space-y-6">
          <p className="text-[10px] font-black uppercase tracking-[0.4em] opacity-50">One App. Infinite Moves.</p>
          <h2 className="text-4xl sm:text-5xl font-black uppercase tracking-tighter leading-[0.9]">
            Ready to ride with<br /><span className="text-primary">EataLyft?</span>
          </h2>
          <p className="text-foreground/60 font-medium max-w-md mx-auto">Book rides, order food, send parcels, and earn money — all in one app across Cameroon.</p>
          <div className="flex flex-wrap gap-3 justify-center pt-2">
            <Button asChild className="bg-primary hover:bg-red-600 text-white font-black uppercase tracking-widest text-[10px] h-14 px-10 rounded-xl shadow-xl shadow-primary/30">
              <Link href="/services/ride-service">Book a Ride</Link>
            </Button>
            <Button asChild variant="outline" className="border-foreground/20 text-foreground/80 hover:bg-foreground/5 font-black uppercase tracking-widest text-[10px] h-14 px-10 rounded-xl">
              <Link href="/services/food-service">Order Food</Link>
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
