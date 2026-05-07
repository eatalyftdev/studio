'use client';

import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';

interface ThemeContextType {
  isDark: boolean;
  toggleTheme: () => void;
}

const ThemeCtx = createContext<ThemeContextType>({ isDark: true, toggleTheme: () => {} });

export function CreatorThemeProvider({ children }: { children: ReactNode }) {
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    try {
      const stored = localStorage.getItem('creator_theme');
      if (stored === 'light') setIsDark(false);
    } catch {}
  }, []);

  const toggleTheme = () => {
    setIsDark(prev => {
      const next = !prev;
      try { localStorage.setItem('creator_theme', next ? 'dark' : 'light'); } catch {}
      return next;
    });
  };

  return <ThemeCtx.Provider value={{ isDark, toggleTheme }}>{children}</ThemeCtx.Provider>;
}

export const useCreatorTheme = () => useContext(ThemeCtx);
