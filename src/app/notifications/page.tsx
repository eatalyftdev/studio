'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, RefreshCw, ArrowUpRight, Inbox } from 'lucide-react';
import { useUser } from '@/firebase';
import { useNotifyCenter } from '@/hooks/useNotifyCenter';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import SiteNav from '@/components/marketing/site-nav';
import SiteFooter from '@/components/marketing/site-footer';

function safeInternalHref(value: string) {
  return value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

export default function NotificationsPage() {
  const router = useRouter();
  const { user, isUserLoading } = useUser();
  const { items, unread, connected, refresh, markRead, markAllRead } = useNotifyCenter();

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.replace('/user/login?redirect=%2Fnotifications');
    }
  }, [isUserLoading, user, router]);

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteNav />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-20 pt-28 sm:px-6 sm:pt-32">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.2em] text-primary">
              <Bell className="size-3.5" /> Your activity
            </p>
            <h1 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">Notifications</h1>
            <p className="mt-2 text-sm text-muted-foreground">Booking updates, account alerts and important service activity.</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">{unread} unread</Badge>
            <Button variant="outline" size="sm" onClick={() => void refresh()} aria-label="Refresh notifications">
              <RefreshCw className="mr-2 size-4" /> Refresh
            </Button>
            <Button size="sm" onClick={() => void markAllRead()} disabled={unread === 0}>
              <CheckCheck className="mr-2 size-4" /> Mark all read
            </Button>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
          <span className={connected ? 'size-2 rounded-full bg-emerald-500' : 'size-2 rounded-full bg-muted-foreground/40'} />
          {connected ? 'Live updates connected' : 'Automatic updates enabled'}
        </div>

        <section className="mt-6 overflow-hidden rounded-3xl border border-border/60 bg-card">
          {isUserLoading ? (
            <div className="space-y-3 p-6">{[1, 2, 3].map((n) => <div key={n} className="h-16 animate-pulse rounded-2xl bg-muted/60" />)}</div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Inbox className="size-7" /></span>
              <h2 className="mt-4 text-lg font-bold">You’re all caught up</h2>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">New booking and account updates will appear here.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {items.map((item) => (
                <Link
                  key={item.id}
                  href={safeInternalHref(item.deepLink)}
                  onClick={() => { if (!item.readAt) void markRead(item.id); }}
                  className="flex min-w-0 items-start gap-4 p-4 transition-colors hover:bg-muted/40 sm:p-5"
                >
                  <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Bell className="size-4" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-bold">{item.title}</span>
                      {!item.readAt && <Badge className="h-5 bg-primary/10 text-primary">New</Badge>}
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{item.body}</span>
                    {item.createdAt && <span className="mt-2 block text-[11px] text-muted-foreground">{new Date(item.createdAt).toLocaleString()}</span>}
                  </span>
                  <ArrowUpRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
