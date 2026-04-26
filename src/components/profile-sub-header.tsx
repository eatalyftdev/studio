'use client';

import React from 'react';
import { ArrowLeft } from 'lucide-react';

export function ProfileSubHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header
      className="sticky top-0 z-40 bg-background/95 backdrop-blur-xl border-b border-border/30"
      // Apple-safe top inset on iOS (notch / dynamic island), with a small
      // floor so the header still has breathing room on Android / web.
      style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 0.5rem)' }}
    >
      <div className="max-w-xl mx-auto w-full px-5 pt-3 pb-3 flex items-center justify-between">
        <button type="button" onClick={onBack} aria-label="Back" className="size-10 rounded-full bg-secondary/50 hover:bg-secondary flex items-center justify-center transition-colors">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-black tracking-tight">{title}</h1>
        <span className="size-10" aria-hidden />
      </div>
    </header>
  );
}
