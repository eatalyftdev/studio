'use client';

import { useState, useEffect } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __pwa_install_prompt: BeforeInstallPromptEvent | null;
    __pwa_install_listeners: Array<(e: BeforeInstallPromptEvent) => void>;
    __pwa_just_installed: boolean | undefined;
  }
}

export function usePWAInstall() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isInstallable, setIsInstallable] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;

    setIsStandalone(standalone);
    if (standalone) return;

    if (window.__pwa_just_installed) {
      setJustInstalled(true);
      return;
    }

    // Read prompt already captured by the early inline script
    if (window.__pwa_install_prompt) {
      setInstallPrompt(window.__pwa_install_prompt);
      setIsInstallable(true);
    }

    // Also listen for future prompt events (e.g. after page navigation)
    const listener = (e: BeforeInstallPromptEvent) => {
      setInstallPrompt(e);
      setIsInstallable(true);
    };

    if (!window.__pwa_install_listeners) window.__pwa_install_listeners = [];
    window.__pwa_install_listeners.push(listener);

    const onInstalled = () => {
      setJustInstalled(true);
      setIsInstallable(false);
      setInstallPrompt(null);
      window.__pwa_install_prompt = null;
    };

    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.__pwa_install_listeners = (window.__pwa_install_listeners || []).filter(
        (fn) => fn !== listener
      );
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = async (): Promise<boolean> => {
    const prompt = installPrompt || window.__pwa_install_prompt;
    if (!prompt) return false;
    try {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') {
        setJustInstalled(true);
        setIsInstallable(false);
        setInstallPrompt(null);
        window.__pwa_install_prompt = null;
      }
      return outcome === 'accepted';
    } catch {
      return false;
    }
  };

  return { isInstallable, isStandalone, justInstalled, promptInstall };
}
