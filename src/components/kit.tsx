'use client';

/**
 * Shared dashboard kit — ONE implementation for every role panel.
 *
 * `PageHeader`, `StatCard`, `EmptyState` and `DataTable` replace the per-role
 * copies (AdminPageHeader, vendor StatCard, bespoke empty states, bespoke
 * tables). New dashboard pages must use these; existing pages migrate
 * opportunistically. Modals/drawers come from `ui/dialog` + `ui/sheet`,
 * toasts from `ui/toaster`, badges from `ui/badge`, tabs from `ui/tabs`,
 * skeletons from `ui/skeleton` — those primitives are already shared and are
 * not duplicated here.
 *
 * Conventions (house): semantic tokens only, 44px minimum targets, logical
 * properties (ms-/me-/start-/end-) for RTL, `motion-reduce:` fallbacks.
 */
import * as React from 'react';
import { SearchX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';

/* ── PageHeader ─────────────────────────────────────────────────────────── */

export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: string;
  sub?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/* ── StatCard ───────────────────────────────────────────────────────────── */

export function StatCard({
  title,
  value,
  detail,
  icon: Icon,
  href,
}: {
  title: string;
  value: string;
  detail?: string;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
}) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-muted-foreground">{title}</p>
          <p className="mt-1 truncate text-2xl font-black tracking-tight text-foreground">{value}</p>
        </div>
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand-red-text">
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </div>
      {detail && <p className="mt-2 text-xs font-medium text-muted-foreground">{detail}</p>}
    </>
  );
  const cls =
    'block rounded-[1.75rem] border border-border/70 bg-card p-5 shadow-sm transition-shadow hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand';
  if (href) {
    return (
      <a href={href} className={cls}>
        {inner}
      </a>
    );
  }
  return <div className={cls}>{inner}</div>;
}

/* ── EmptyState ─────────────────────────────────────────────────────────── */

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[1.75rem] border border-dashed border-border/70 bg-muted/20 px-6 py-12 text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <SearchX className="size-5" aria-hidden="true" />
      </span>
      <p className="text-sm font-bold text-foreground">{title}</p>
      {body && <p className="max-w-[42ch] text-sm text-muted-foreground">{body}</p>}
      {action}
    </div>
  );
}

/* ── DataTable (table on desktop, card list on mobile) ───────────────────── */

export interface DataColumn<T> {
  /** Column heading (hidden on mobile cards, exposed via data-label). */
  header: string;
  /** Cell content. */
  render: (row: T) => React.ReactNode;
  /** Accessible label stamped on the mobile card cell. */
  label: string;
  className?: string;
}

export function DataTable<T extends { id: string | number }>({
  columns,
  rows,
  keyOf,
  emptyTitle = 'Nothing here yet',
  emptyBody,
  loading = false,
  loadingRows = 3,
}: {
  columns: Array<DataColumn<T>>;
  rows: T[];
  keyOf?: (row: T) => string | number;
  emptyTitle?: string;
  emptyBody?: string;
  loading?: boolean;
  loadingRows?: number;
}) {
  const key = keyOf ?? ((r: T) => r.id);

  if (loading) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading">
        {Array.from({ length: loadingRows }).map((_, i) => (
          <Skeleton key={i} className="h-14 w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return <EmptyState title={emptyTitle} body={emptyBody} />;
  }

  return (
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto rounded-[1.75rem] border border-border/70 bg-card md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border/60 text-start">
              {columns.map((c) => (
                <th
                  key={c.header}
                  scope="col"
                  className={cn(
                    'px-4 py-3 text-start text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground',
                    c.className,
                  )}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={key(row)} className="border-b border-border/40 last:border-0">
                {columns.map((c) => (
                  <td key={c.header} className={cn('px-4 py-3 align-top text-foreground', c.className)}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile card list */}
      <ul className="space-y-2 md:hidden">
        {rows.map((row) => (
          <li
            key={key(row)}
            className="rounded-[1.75rem] border border-border/70 bg-card p-4 shadow-sm"
          >
            <dl className="space-y-2">
              {columns.map((c) => (
                <div key={c.header} className="flex items-start justify-between gap-3">
                  <dt className="shrink-0 text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
                    {c.label}
                  </dt>
                  <dd className="min-w-0 text-end text-sm font-medium text-foreground">{c.render(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ── Skeleton list (loading state for feeds) ─────────────────────────────── */

export function SkeletonList({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-[1.75rem]" />
      ))}
    </div>
  );
}

export { Button as KitButton };
