'use client';

import * as React from 'react';
import { useTheme } from 'next-themes';
import { Moon, Monitor, Sun } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/lib/i18n';

type Mode = 'light' | 'dark' | 'system';

const modes: Array<{ id: Mode; icon: typeof Sun; label: string }> = [
  { id: 'light', icon: Sun, label: 'light_mode' },
  { id: 'system', icon: Monitor, label: 'system_mode' },
  { id: 'dark', icon: Moon, label: 'dark_mode' },
];

interface ThemeToggleProps {
  className?: string;
  size?: 'sm' | 'md';
}

/**
 * Premium segmented theme toggle (light / system / dark).
 * Backed by next-themes; persists under the existing "theme" storage key
 * so the legacy ThemeSwitch stays in sync.
 */
export function ThemeToggle({ className, size = 'md' }: ThemeToggleProps) {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { t } = useTranslation();

  const dim = size === 'sm' ? 'h-9 gap-0.5 p-0.5' : 'h-10 gap-1 p-1';
  const btn = size === 'sm' ? 'size-8' : 'size-8';
  const icon = size === 'sm' ? 'size-4' : 'size-[18px]';

  return (
    <div
      role="group"
      aria-label={t('theme')}
      className={cn('inline-flex items-center rounded-full border border-border bg-muted/70', dim, className)}
    >
      {modes.map(({ id, icon: Icon, label }) => {
        const active = id === 'system' ? theme === 'system' : resolvedTheme === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            aria-label={t(label)}
            title={t(label)}
            data-active={active}
            onClick={() => setTheme(id)}
            className={cn(
              'inline-flex items-center justify-center rounded-full text-muted-foreground transition-all duration-200',
              'hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-1 focus-visible:ring-offset-background',
              'active:scale-95',
              btn,
              active && 'bg-white text-brand shadow-sm ring-1 ring-border dark:bg-ink dark:text-brand',
            )}
          >
            <Icon className={icon} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

export default ThemeToggle;