'use client';

/**
 * EataLyft FX — CurrencyToggle (Phase 3)
 *
 * Nav currency selector. Pill button shows the active currency symbol + code
 * (same styling as LanguageToggle); dropdown lists selectable currencies
 * with flags. Manual picks persist via the currency context.
 */
import * as React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useCurrency } from '@/lib/currency';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const PILL_CLASS =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-border bg-muted/70 px-3 text-xs font-semibold text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background';

export function CurrencyToggle({ className }: { className?: string }) {
  const { currency, currencies, setCurrency, loading } = useCurrency();
  const active = currencies.find((c) => c.code === currency);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label="Select currency" title="Select currency" className={cn(PILL_CLASS, className)}>
          <span aria-hidden="true">{active?.icon ?? '💱'}</span>
          {loading ? '···' : active?.code ?? currency}
          <ChevronDown className="size-3 opacity-70" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 rounded-2xl p-1.5">
        <DropdownMenuLabel>
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Display currency</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {(currencies.length > 0 ? currencies : [{ code: 'XAF', name: 'Central African CFA Franc', symbol: 'FCFA', icon: '🇨🇲', decimalPlaces: 0, isSelectable: true }]).map((c) => (
          <DropdownMenuItem
            key={c.code}
            onSelect={() => setCurrency(c.code)}
            className="cursor-pointer rounded-xl py-2.5"
          >
            <span className="mr-2 text-base" aria-hidden="true">{c.icon}</span>
            <span className="flex flex-col">
              <span className="text-sm font-semibold text-foreground">
                {c.code} <span className="font-normal text-muted-foreground">· {c.symbol}</span>
              </span>
              <span className="text-xs text-muted-foreground">{c.name}</span>
            </span>
            {c.code === currency && <Check className="ml-auto size-4 text-brand" aria-hidden="true" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export default CurrencyToggle;
