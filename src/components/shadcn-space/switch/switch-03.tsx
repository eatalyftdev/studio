'use client';

import { useEffect, useId, useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { readThemePreference, writeThemePreference } from '@/lib/user-preferences';
import { MoonIcon, SunIcon } from 'lucide-react';

export interface ThemeSwitchProps {
  className?: string;
  onThemeChange?: (theme: 'light' | 'dark') => void;
}

function applyTheme(theme: 'light' | 'dark') {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  writeThemePreference(theme);
}

export function ThemeSwitch({ className, onThemeChange }: ThemeSwitchProps) {
  const id = useId();
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const nextIsDark = readThemePreference(document.documentElement.classList.contains('dark') ? 'dark' : 'light') === 'dark';
    setIsDark(nextIsDark);
    document.documentElement.classList.toggle('dark', nextIsDark);
  }, []);

  const setTheme = (nextIsDark: boolean) => {
    const theme = nextIsDark ? 'dark' : 'light';
    setIsDark(nextIsDark);
    applyTheme(theme);
    onThemeChange?.(theme);
  };

  return (
    <div className={cn('group inline-flex items-center gap-2', className)}>
      <button
        type="button"
        id={`${id}-light`}
        className={cn('cursor-pointer rounded-md p-1 text-left text-sm font-medium transition-colors hover:bg-accent', isDark && 'text-foreground/50')}
        aria-controls={id}
        aria-label="Use light mode"
        onClick={() => setTheme(false)}
      >
        <SunIcon className="size-4" aria-hidden="true" />
      </button>

      <Switch
        id={id}
        checked={isDark}
        onCheckedChange={setTheme}
        aria-labelledby={`${id}-light ${id}-dark`}
        aria-label="Toggle between dark and light mode"
      />

      <button
        type="button"
        id={`${id}-dark`}
        className={cn('cursor-pointer rounded-md p-1 text-right text-sm font-medium transition-colors hover:bg-accent', !isDark && 'text-foreground/50')}
        aria-controls={id}
        aria-label="Use dark mode"
        onClick={() => setTheme(true)}
      >
        <MoonIcon className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}

const SwitchToggleThemeDemo = () => <ThemeSwitch />;

export default SwitchToggleThemeDemo;
