'use client';

/**
 * Shared admin-page primitives (Phase 3).
 *
 * One consistent language for every new admin page: page header, filter bar,
 * data table with bulk-select, status badges, empty state, skeleton rows,
 * confirm dialog, and CSV export. All motion ≤200ms, transform/opacity only.
 */
import * as React from 'react';
import { motion } from 'framer-motion';
import { Download, Inbox, Search } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { MotionButton } from '@/components/ui/motion-button';

/**
 * Translate with English fallback: returns `fallback` when the key is
 * missing so untranslated surfaces never render raw `adm_*` keys.
 */
export function tx(t: (key: string, options?: Record<string, string | number>) => string, key: string, fallback: string, options?: Record<string, string | number>): string {
  const v = t(key, options);
  return v === key ? fallback : v;
}

export function useAdminText() {
  const { t } = useTranslation();
  return React.useCallback((key: string, fallback: string, options?: Record<string, string | number>) => tx(t, key, fallback, options), [t]);
}

export function AdminPageHeader({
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

export function StatusBadge({ status }: { status: string }) {
  const s = status.toLowerCase();
  const cls =
    s.includes('active') || s.includes('success') || s.includes('completed') || s.includes('allow') || s.includes('paid')
      ? 'bg-success-soft text-success'
      : s.includes('pending') || s.includes('warning') || s.includes('review')
        ? 'bg-warning-soft text-warning'
        : s.includes('fail') || s.includes('block') || s.includes('suspend') || s.includes('error') || s.includes('delete') || s.includes('fraud')
          ? 'bg-error-soft text-error'
          : 'bg-brand-soft text-brand';
  return <Badge className={cn('rounded-full border-none px-2.5 font-semibold', cls)}>{status}</Badge>;
}

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  className?: string;
}

export function AdminTable<T extends { id: string }>({
  columns,
  rows,
  loading,
  error,
  onRetry,
  searchKeys,
  emptyHint,
  bulkActions,
  rowKey,
}: {
  columns: Column<T>[];
  rows: T[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** Row fields (dot paths) matched by the search box. Omit to hide search. */
  searchKeys?: string[];
  emptyHint?: string;
  bulkActions?: Array<{ label: string; onSelect: (ids: string[]) => void | Promise<void> }>;
  rowKey?: (row: T) => string;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = React.useState('');
  const [selected, setSelected] = React.useState<string[]>([]);
  const keyOf = rowKey ?? ((r: T) => r.id);

  const get = (row: T, path: string): unknown =>
    path.split('.').reduce<unknown>((acc, k) => (acc as Record<string, unknown> | null)?.[k], row);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !searchKeys) return rows;
    return rows.filter((r) => searchKeys.some((k) => String(get(r, k) ?? '').toLowerCase().includes(q)));
  }, [rows, query, searchKeys]);

  React.useEffect(() => setSelected((s) => s.filter((id) => filtered.some((r) => keyOf(r) === id))), [filtered, keyOf]);

  const toggleAll = () => {
    setSelected((s) => (s.length === filtered.length && filtered.length > 0 ? [] : filtered.map(keyOf)));
  };

  const exportCsv = () => {
    const head = columns.map((c) => c.header).join(',');
    const lines = filtered.map((r) =>
      columns
        .map((c) => {
          const v = c.key.split('.').reduce<unknown>((acc, k) => (acc as Record<string, unknown> | null)?.[k], r);
          return JSON.stringify(v ?? '');
        })
        .join(','),
    );
    const blob = new Blob([[head, ...lines].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `export-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="overflow-hidden rounded-2xl border border-border" aria-busy="true" aria-label={tx(t, 'admin_loading', 'Loading')}>
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex gap-3 border-b border-border/50 p-4 last:border-none">
            <div className="h-4 flex-1 animate-pulse rounded-md bg-muted" />
            <div className="h-4 w-24 animate-pulse rounded-md bg-muted" />
            <div className="h-4 w-16 animate-pulse rounded-md bg-muted" />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-border p-10 text-center">
        <p className="text-sm font-semibold text-error">{error}</p>
        {onRetry && (
          <MotionButton variant="outline" size="sm" onClick={onRetry} className="mt-4">
            {tx(t, 'admin_retry', 'Retry')}
          </MotionButton>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {searchKeys && (
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('shell_search')}
              aria-label={t('shell_search')}
              className="h-11 rounded-xl bg-muted/50 pl-9"
            />
          </div>
        )}
        <MotionButton variant="outline" size="sm" onClick={exportCsv} disabled={filtered.length === 0}>
          <Download className="size-4" aria-hidden="true" /> CSV
        </MotionButton>
        {selected.length > 0 && bulkActions?.map((a) => (
          <MotionButton key={a.label} variant="secondary" size="sm" onClick={() => a.onSelect(selected)}>
            {a.label} ({selected.length})
          </MotionButton>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border p-12 text-center">
          <Inbox className="mx-auto size-8 text-muted-foreground/40" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-foreground">{t('shell_palette_none')}</p>
          {emptyHint && <p className="mt-1 text-xs text-muted-foreground">{emptyHint}</p>}
        </div>
      ) : (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="overflow-x-auto rounded-2xl border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                {bulkActions && (
                  <TableHead className="w-10">
                    <Checkbox
                      checked={selected.length === filtered.length && filtered.length > 0}
                      onCheckedChange={toggleAll}
                      aria-label={tx(t, 'admin_select_all', 'Select all')}
                    />
                  </TableHead>
                )}
                {columns.map((c) => (
                  <TableHead key={c.key} className={c.className}>{c.header}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((row) => {
                const id = keyOf(row);
                return (
                  <TableRow key={id}>
                    {bulkActions && (
                      <TableCell>
                        <Checkbox
                          checked={selected.includes(id)}
                          onCheckedChange={() =>
                            setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
                          }
                          aria-label={`${tx(t, 'admin_select', 'Select')} ${id}`}
                        />
                      </TableCell>
                    )}
                    {columns.map((c) => (
                      <TableCell key={c.key} className={c.className}>{c.render(row)}</TableCell>
                    ))}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </motion.div>
      )}
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel = 'Confirm',
  onConfirm,
  loading,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  body: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
  loading?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-xl">{tx(t, 'admin_cancel', 'Cancel')}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => { e.preventDefault(); onConfirm(); }}
            className="rounded-xl bg-error text-brand-fg hover:bg-error/90"
          >
            {loading ? tx(t, 'admin_working', 'Working…') : (confirmLabel ?? tx(t, 'admin_confirm', 'Confirm'))}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
