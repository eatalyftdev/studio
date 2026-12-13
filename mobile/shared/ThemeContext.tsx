import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { StyleSheet, useColorScheme, Appearance, View } from 'react-native';
import { EataTokens, ColorMode, getColor } from '@theme/tokens';

interface ThemeContextValue {
  mode: ColorMode;
  toggleTheme: () => void;
  setMode: (mode: ColorMode) => void;
  colors: typeof EataTokens.colors.light;
  spacing: typeof EataTokens.spacing;
  radius: typeof EataTokens.radius;
  typography: typeof EataTokens.typography;
  motion: typeof EataTokens.motion;
  getColor: (path: string) => string;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemColorScheme = useColorScheme();
  const [mode, setMode] = useState<ColorMode>(() => {
    // Check localStorage first, then system preference
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('eatalyft-theme') as ColorMode | null;
      if (stored) return stored;
    }
    return systemColorScheme ?? 'dark';
  });

  const toggleTheme = () => {
    setMode(prev => prev === 'light' ? 'dark' : 'light');
  };

  const setModeDirect = (newMode: ColorMode) => {
    setMode(newMode);
    if (typeof window !== 'undefined') {
      localStorage.setItem('eatalyft-theme', newMode);
    }
  };

  const colors = useMemo(() => getColor(mode, ''), [mode]);

  const value = useMemo(() => ({
    mode,
    toggleTheme,
    setMode: setModeDirect,
    colors,
    spacing: EataTokens.spacing,
    radius: EataTokens.radius,
    typography: EataTokens.typography,
    motion: EataTokens.motion,
    getColor: (path: string) => getColor(mode, path),
  }), [mode]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

export function useColorScheme() {
  return useTheme().mode;
}

export function withTheme<T extends React.ComponentType<any>>(Component: T) {
  return function WithThemeComponent(props: any) {
    return (
      <ThemeProvider>
        <Component {...props} />
      </ThemeProvider>
    );
  };
}