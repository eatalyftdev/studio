'use client';

import Link from 'next/link';
import Image from 'next/image';
import { cn } from '@/lib/utils';

type BotVariant = 'floating' | 'inline' | 'hero';

interface EatalyftBotProps {
  variant?: BotVariant;
  href?: string;
  label?: string;
  sublabel?: string;
  className?: string;
  size?: number;
  onClick?: () => void;
}

/**
 * EatalyftBot — animated brand mascot that links to the support hub.
 * - `floating`: bottom-left fixed widget (pairs with WhatsApp on the right)
 * - `inline`: small clickable bot for in-page placement (e.g. profile menu)
 * - `hero`: large centered mascot for support pages
 */
export function EatalyftBot({
  variant = 'floating',
  href = '/profile/support',
  label = 'Ask EataBot',
  sublabel = 'Support · Tickets',
  className,
  size,
  onClick,
}: EatalyftBotProps) {
  const imgSize = size ?? (variant === 'hero' ? 220 : variant === 'inline' ? 56 : 72);

  const inner = (
    <div className="relative animate-bot-float will-change-transform">
      <div className="absolute inset-0 rounded-full bg-primary/30 blur-2xl opacity-60 -z-10 scale-90" />
      <Image
        src="/eatalyft-bot.png"
        alt="EataLyft Support Bot"
        width={imgSize}
        height={imgSize}
        priority={variant === 'hero'}
        className={cn(
          'object-contain drop-shadow-2xl select-none',
          variant !== 'hero' && 'animate-bot-wave'
        )}
        style={{ width: imgSize, height: imgSize }}
      />
    </div>
  );

  if (variant === 'hero') {
    return (
      <div className={cn('relative flex items-center justify-center', className)}>
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="size-48 rounded-full border border-primary/20 border-dashed animate-[spin_25s_linear_infinite]" />
          <div className="absolute size-64 rounded-full border border-primary/10 border-dashed animate-[spin_40s_linear_infinite_reverse]" />
        </div>
        {inner}
      </div>
    );
  }

  if (variant === 'inline') {
    const Wrap: any = onClick ? 'button' : Link;
    const wrapProps: any = onClick ? { onClick, type: 'button' } : { href };
    return (
      <Wrap
        {...wrapProps}
        className={cn(
          'group flex items-center gap-4 p-4 rounded-2xl bg-card border border-border/50 hover:border-primary/40 transition-all active:scale-[0.98] shadow-sm w-full text-left',
          className
        )}
      >
        <div className="relative size-14 shrink-0 flex items-center justify-center bg-primary/5 rounded-2xl border border-primary/10 overflow-hidden">
          {inner}
        </div>
        <div className="flex flex-col leading-tight flex-1 min-w-0">
          <span className="text-[9px] font-black uppercase tracking-[0.25em] text-primary">{sublabel}</span>
          <span className="font-black text-sm uppercase tracking-tighter text-foreground">{label}</span>
          <span className="text-[10px] font-medium text-muted-foreground truncate">Tap to open a ticket</span>
        </div>
        <span className="text-[9px] font-black uppercase tracking-widest text-primary opacity-60 group-hover:opacity-100 transition-opacity">
          Chat →
        </span>
      </Wrap>
    );
  }

  // floating
  const Wrap: any = onClick ? 'button' : Link;
  const wrapProps: any = onClick
    ? { onClick, type: 'button' }
    : { href };
  return (
    <div
      className={cn(
        'fixed bottom-24 left-6 z-[60] flex flex-col items-start gap-2 animate-in slide-in-from-left-10 duration-1000',
        className
      )}
    >
      <Wrap
        {...wrapProps}
        aria-label="Open EataBot support"
        className="group relative flex items-center justify-center"
      >
        {inner}
        {/* Notification pulse */}
        <span className="absolute top-1 right-1 size-3.5 bg-primary rounded-full border-2 border-background shadow-lg animate-pulse" />
        {/* Tooltip */}
        <span className="absolute left-[calc(100%+0.75rem)] top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-2xl bg-background/95 backdrop-blur-md border border-border shadow-xl opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all pointer-events-none whitespace-nowrap text-[10px] font-black uppercase tracking-widest text-foreground">
          {label}
        </span>
      </Wrap>
    </div>
  );
}

export default EatalyftBot;
