'use client';

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Cookie, X, Shield, Lock, Bell, MapPin, Navigation } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * EataLyft — Integrated Privacy & Permission Consent
 * Handles cookies, location awareness, and notification readiness.
 */
export default function CookieConsent() {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const consent = localStorage.getItem('eatalyft-privacy-consent');
    if (!consent) {
      const timer = setTimeout(() => setIsVisible(true), 2500);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleConsent = (level: 'all' | 'essential') => {
    localStorage.setItem('eatalyft-privacy-consent', level);
    setIsVisible(false);
    
    // Trigger permission requests if 'all' is accepted
    if (level === 'all') {
      requestCorePermissions();
    }
  };

  const requestCorePermissions = async () => {
    // 1. Request Location if possible
    if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(() => {}, () => {});
    }
    
    // 2. Request Notifications if supported
    if ("Notification" in window && Notification.permission === "default") {
        await Notification.requestPermission();
    }
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ y: 100, opacity: 0, scale: 0.95 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 100, opacity: 0, scale: 0.95 }}
          className="fixed bottom-6 inset-x-6 z-[9999] flex justify-center pointer-events-none"
        >
          <div className="w-full max-w-5xl bg-[#09090B]/95 backdrop-blur-3xl text-white rounded-[32px] shadow-[0_32px_64px_-16px_rgba(0,0,0,0.6)] border border-white/10 p-6 md:p-8 pointer-events-auto flex flex-col md:flex-row items-center gap-8 relative overflow-hidden group">
            {/* Animated accent background */}
            <div className="absolute -bottom-24 -left-24 size-64 bg-primary/10 rounded-full blur-[100px] group-hover:bg-primary/20 transition-colors duration-700" />
            
            <div className="relative flex items-center gap-6 flex-1">
                <div className="size-16 shrink-0 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center border border-primary/20 shadow-inner">
                    <Shield className="size-8 text-primary" />
                </div>
                
                <div className="space-y-1.5">
                    <h3 className="text-xl font-black tracking-tight uppercase italic flex items-center gap-2">
                        System Protocol <span className="text-[10px] bg-primary px-2 py-0.5 rounded text-white not-italic tracking-widest font-black">v2.0</span>
                    </h3>
                    <p className="text-sm text-white/50 font-medium leading-relaxed max-w-2xl">
                        EataLyft requires <span className="text-white font-bold">Location</span> and <span className="text-white font-bold">Smart Cookies</span> to optimize your transit grid and coordinate logistics. By accepting, you enable full autonomy and real-time fleet synchronization.
                    </p>
                </div>
            </div>

            <div className="relative flex flex-col sm:flex-row gap-4 w-full md:w-auto shrink-0">
              <Button 
                variant="ghost" 
                onClick={() => handleConsent('essential')}
                className="rounded-2xl px-8 h-14 border border-white/5 bg-white/[0.02] hover:bg-white/10 text-white/60 font-bold text-xs uppercase tracking-widest transition-all"
              >
                Essential Only
              </Button>
              <Button 
                onClick={() => handleConsent('all')}
                className="rounded-2xl px-10 h-14 bg-primary hover:bg-primary/90 text-white font-black text-xs uppercase tracking-[0.2em] shadow-2xl shadow-primary/30 active:scale-95 transition-all flex items-center gap-2"
              >
                Accept Protocol
                <Navigation size={14} className="rotate-45" />
              </Button>
            </div>

            <button 
              onClick={() => setIsVisible(false)}
              className="absolute top-4 right-4 p-2 text-white/20 hover:text-white transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
