import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EataTokens } from './tokens';

export type ThemeMode = 'light' | 'dark';
type ThemeContextValue = {
  mode: ThemeMode;
  colors: typeof EataTokens.colors.light;
  setMode: (mode: ThemeMode) => Promise<void>;
  toggleMode: () => Promise<void>;
};

const STORAGE_KEY = 'eatalyft.customer.theme';
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function EataThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('light');

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY).then((saved) => {
      if (mounted && (saved === 'light' || saved === 'dark')) setModeState(saved);
    }).catch(() => {});
    return () => { mounted = false; };
  }, []);

  const setMode = async (next: ThemeMode) => {
    setModeState(next);
    await AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
  };

  const value = useMemo<ThemeContextValue>(() => ({
    mode,
    colors: EataTokens.colors[mode],
    setMode,
    toggleMode: () => setMode(mode === 'light' ? 'dark' : 'light'),
  }), [mode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useEataTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useEataTheme must be used inside EataThemeProvider');
  return value;
}
