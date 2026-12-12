import { getApiBaseUrl } from '@components/ui/apiBase';
import React, { createContext, useCallback, useContext, useState } from 'react';
import { TopToastBanner, type ToastNotice } from './TopToastBanner';

interface ToastContextValue {
  showToast: (title: string, body?: string, tone?: 'info' | 'success' | 'error') => void;
  reportAuthFailure: (context: string, rawError: unknown, userTitle?: string, userBody?: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  reportAuthFailure: () => {},
});

export function useInAppToast() {
  return useContext(ToastContext);
}

export function InAppToastProvider({ children }: { children: React.ReactNode }) {
  const [notice, setNotice] = useState<ToastNotice | null>(null);

  const showToast = useCallback((title: string, body?: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setNotice({ id: String(Date.now()), title, body, tone });
  }, []);

  const reportAuthFailure = useCallback(
    (context: string, rawError: unknown, userTitle = 'Registration failed', userBody = 'Unable to complete request. Please try again.') => {
      const techMsg = rawError instanceof Error ? rawError.message : String(rawError);
      // Silently log technical error to backend for admin review
      const apiBase = getApiBaseUrl();
      fetch(`${apiBase}/api/health`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Client-Log': context },
        body: JSON.stringify({ context, error: techMsg, ts: new Date().toISOString() }),
      }).catch(() => {});

      // Show clean user-facing in-app top banner
      setNotice({ id: String(Date.now()), title: userTitle, body: userBody, tone: 'error' });
    },
    []
  );

  return (
    <ToastContext.Provider value={{ showToast, reportAuthFailure }}>
      <TopToastBanner notice={notice} onDismiss={() => setNotice(null)} />
      {children}
    </ToastContext.Provider>
  );
}