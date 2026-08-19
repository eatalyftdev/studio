'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Check, Cookie, MapPin, Navigation, Shield, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/lib/i18n';

type ConsentStage = 'privacy' | 'location' | 'notifications';
type ConsentChoice = 'all' | 'essential';

const CONSENT_KEY = 'eatalyft-privacy-consent';
const PERMISSIONS_KEY = 'eatalyft-permissions-complete';

const copy = {
  en: {
    privacy: { label: 'Privacy & cookies', title: 'Choose your privacy settings', body: 'EataLyft uses essential cookies to keep the service secure. Optional permissions help us tailor maps, updates, and service coordination.', primary: 'Accept and continue', secondary: 'Essential only' },
    location: { label: 'Step 2 of 3 · Location', title: 'Enable location when you need it', body: 'Location is used only when a service flow needs your position, such as finding nearby support or sharing a pickup point.', primary: 'Allow location', secondary: 'Not now' },
    notifications: { label: 'Step 3 of 3 · Notifications', title: 'Stay updated on your requests', body: 'Allow notifications for booking updates, Agent fulfillment status, payment confirmations, and important account messages.', primary: 'Allow notifications', secondary: 'Not now' },
    privacyNote: 'You can change these choices later in your account settings.', close: 'Close consent dialog', progress: 'Progress',
  },
  fr: {
    privacy: { label: 'Confidentialité et cookies', title: 'Choisissez vos réglages', body: 'EataLyft utilise les cookies essentiels pour sécuriser le service. Les autorisations facultatives facilitent les cartes, les mises à jour et le suivi des demandes.', primary: 'Accepter et continuer', secondary: 'Essentiels uniquement' },
    location: { label: 'Étape 2 sur 3 · Localisation', title: 'Activez la localisation si nécessaire', body: 'La localisation est utilisée uniquement lorsqu’un service en a besoin, par exemple pour trouver une aide proche ou partager un point de prise en charge.', primary: 'Autoriser la localisation', secondary: 'Pas maintenant' },
    notifications: { label: 'Étape 3 sur 3 · Notifications', title: 'Restez informé de vos demandes', body: 'Autorisez les notifications pour les réservations, le suivi Agent, les confirmations de paiement et les messages importants du compte.', primary: 'Autoriser les notifications', secondary: 'Pas maintenant' },
    privacyNote: 'Vous pourrez modifier ces choix dans les réglages de votre compte.', close: 'Fermer la boîte de consentement', progress: 'Progression',
  },
} as const;

export default function CookieConsent() {
  const { language } = useTranslation();
  const [stage, setStage] = useState<ConsentStage | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const text = useMemo(() => copy[language === 'fr' ? 'fr' : 'en'], [language]);

  useEffect(() => {
    const consent = localStorage.getItem(CONSENT_KEY);
    const permissionsComplete = localStorage.getItem(PERMISSIONS_KEY) === 'true';
    if (consent && (consent === 'essential' || permissionsComplete)) return;

    const timer = window.setTimeout(() => {
      setStage(consent === 'all' ? 'location' : 'privacy');
      setIsVisible(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, []);

  const finish = () => {
    localStorage.setItem(PERMISSIONS_KEY, 'true');
    setIsVisible(false);
    setStage(null);
  };

  const requestLocation = () => {
    if (!('geolocation' in navigator)) {
      setStage('notifications');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      () => setStage('notifications'),
      () => setStage('notifications'),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    );
  };

  const requestNotifications = async () => {
    if ('Notification' in window && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch { /* Permission can be denied by browser policy. */ }
    }
    finish();
  };

  const handlePrimary = () => {
    if (stage === 'privacy') {
      localStorage.setItem(CONSENT_KEY, 'all');
      setStage('location');
    } else if (stage === 'location') {
      requestLocation();
    } else {
      void requestNotifications();
    }
  };

  const handleSecondary = () => {
    if (stage === 'privacy') {
      localStorage.setItem(CONSENT_KEY, 'essential');
      finish();
    } else if (stage === 'location') {
      setStage('notifications');
    } else {
      finish();
    }
  };

  const handleClose = () => {
    sessionStorage.setItem('eatalyft-consent-deferred', 'true');
    setIsVisible(false);
    setStage(null);
  };

  const current = stage ? text[stage] : null;
  const Icon = stage === 'privacy' ? Cookie : stage === 'location' ? MapPin : Bell;
  const progress = stage === 'privacy' ? 1 : stage === 'location' ? 2 : 3;

  return (
    <AnimatePresence>
      {isVisible && current && (
        <motion.div
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex justify-center p-3 sm:p-5"
          aria-live="polite"
        >
          <section className="pointer-events-auto relative w-full max-w-3xl overflow-hidden rounded-[26px] border border-border/60 bg-background/95 p-5 text-foreground shadow-2xl shadow-black/20 backdrop-blur-xl sm:p-6" role="dialog" aria-modal="false" aria-label={current.title}>
            <div className="absolute inset-x-0 top-0 h-1 bg-muted" aria-hidden="true">
              <div className="h-full bg-primary transition-all duration-300" style={{ width: `${(progress / 3) * 100}%` }} />
            </div>
            <div className="flex items-start gap-4 pr-7">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15 sm:size-12">
                <Icon className="size-5 sm:size-6" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="mb-1 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                  <span>{current.label}</span>
                  <span className="text-muted-foreground" aria-label={`${text.progress}: ${progress} / 3`}>{progress}/3</span>
                </div>
                <h2 className="text-lg font-bold tracking-tight sm:text-xl">{current.title}</h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{current.body}</p>
              </div>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">{text.privacyNote}</p>
              <div className="flex w-full gap-2 sm:w-auto">
                <Button variant="ghost" onClick={handleSecondary} className="h-11 flex-1 rounded-xl px-4 text-xs font-bold uppercase tracking-wider sm:flex-none">{current.secondary}</Button>
                <Button onClick={handlePrimary} className="h-11 flex-1 rounded-xl px-5 text-xs font-bold uppercase tracking-wider shadow-lg shadow-primary/20 sm:flex-none">
                  {current.primary}
                  {stage === 'notifications' ? <Check className="ml-2 size-4" /> : <Navigation className="ml-2 size-4 rotate-45" />}
                </Button>
              </div>
            </div>
            <button type="button" onClick={handleClose} className="absolute right-4 top-4 rounded-full p-1.5 text-muted-foreground transition hover:bg-muted hover:text-foreground" aria-label={text.close}>
              <X className="size-4" />
            </button>
          </section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
