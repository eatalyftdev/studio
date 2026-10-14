'use client';

/**
 * Eatalyft Super-App SVG icon kit (blended from the PWA design spec).
 *
 * Standalone vector assets: 24x24 viewBox, 2px strokes, `currentColor` —
 * they inherit surrounding text color and both themes with no extra CSS.
 * Each icon accepts `size` + `className`, matching the lucide prop shape so
 * they drop into BottomPillNav items directly.
 */

export interface IconProps {
  size?: number | string;
  strokeWidth?: number | string;
  className?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}

function base({ size = 24, strokeWidth = 2, className, ...rest }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true as const,
    ...rest,
  };
}

/* ── A. Navigation tabs ─────────────────────────────────────────────── */

export function IconHome(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 0 1-1.5 1.5H4.5A1.5 1.5 0 0 1 3 20v-9.5z" />
      <path d="M9 21v-6a3 3 0 0 1 6 0v6" />
    </svg>
  );
}

export function IconServices(p: IconProps) {
  return (
    <svg {...base(p)}>
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
      <circle cx="17.5" cy="17.5" r="3.5" />
    </svg>
  );
}

export function IconWallet(p: IconProps) {
  return (
    <svg {...base(p)}>
      <rect x="2" y="5" width="20" height="15" rx="3" />
      <path d="M2 9.5h20" />
      <path d="M16 14h3a1 1 0 0 1 1 1v0a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v0a1 1 0 0 1 1-1z" />
    </svg>
  );
}

export function IconActivity(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
  );
}

export function IconProfile(p: IconProps) {
  return (
    <svg {...base(p)}>
      <circle cx="12" cy="7" r="4" />
      <path d="M4 21v-1.5a5.5 5.5 0 0 1 11 0V21" />
    </svg>
  );
}

export function IconSettings(p: IconProps) {
  return (
    <svg {...base(p)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

/* ── B. Wallet & transactions ───────────────────────────────────────── */

export function IconTopUp(p: IconProps) {
  return (
    <svg {...base(p)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v8" />
      <path d="M8 12h8" />
    </svg>
  );
}

export function IconSendMoney(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M22 2L11 13" />
      <path d="M22 2l-7 20-4-9-9-4 20-7z" />
    </svg>
  );
}

export function IconHistory(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function IconMoneyIn(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M12 19V5" />
      <path d="M5 12l7 7 7-7" />
    </svg>
  );
}

export function IconMoneyOut(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M12 5v14" />
      <path d="M19 12l-7-7-7 7" />
    </svg>
  );
}

export function IconReceipt(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M4 2v20l3-2 3 2 3-2 3 2 3-2 3 2V2l-3 2-3-2-3 2-3-2-3 2-3-2z" />
      <path d="M8 8h8" />
      <path d="M8 12h8" />
      <path d="M8 16h4" />
    </svg>
  );
}

/* ── C. Service cards ───────────────────────────────────────────────── */

export function IconBusTicket(p: IconProps) {
  return (
    <svg {...base(p)}>
      <rect x="4" y="3" width="16" height="15" rx="3" />
      <path d="M4 9h16" />
      <circle cx="7.5" cy="14.5" r="1.5" />
      <circle cx="16.5" cy="14.5" r="1.5" />
      <path d="M6 18v2" />
      <path d="M18 18v2" />
    </svg>
  );
}

export function IconHotel(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M3 21h18" />
      <path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16" />
      <path d="M9 7h1" />
      <path d="M14 7h1" />
      <path d="M9 11h1" />
      <path d="M14 11h1" />
      <path d="M9 15h1" />
      <path d="M14 15h1" />
      <path d="M10 21v-3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v3" />
    </svg>
  );
}

export function IconHandyman(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.77 3.77z" />
    </svg>
  );
}

export function IconNanny(p: IconProps) {
  return (
    <svg {...base(p)}>
      <circle cx="9" cy="7" r="3.5" />
      <path d="M3 18.5a6 6 0 0 1 12 0V20H3v-1.5z" />
      <circle cx="17.5" cy="11.5" r="2.5" />
      <path d="M15.5 20v-1.5a4 4 0 0 1 5.5-3.7" />
    </svg>
  );
}

/* ── D. Profile, KYC & verification ─────────────────────────────────── */

export function IconKycShield(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function IconIdCard(p: IconProps) {
  return (
    <svg {...base(p)}>
      <rect x="2" y="4" width="20" height="16" rx="3" />
      <circle cx="8" cy="11" r="2.5" />
      <path d="M14 9h4" />
      <path d="M14 13h4" />
      <path d="M5 17a3 3 0 0 1 6 0" />
    </svg>
  );
}

export function IconEditPen(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
    </svg>
  );
}

export function IconCamera(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

export function IconPin(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

/* ── E. Settings, security & control ────────────────────────────────── */

export function IconLock(p: IconProps) {
  return (
    <svg {...base(p)}>
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export function IconFingerprint(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
      <path d="M14 13.12c0 2.38 0 4.38-.4 6.88" />
      <path d="M2 12a10 10 0 0 1 18-6" />
      <path d="M20 12c0 3.3-1.4 6.4-3.7 8.5" />
      <path d="M5.5 17c1.5 2 3.5 3 6.5 3" />
      <path d="M8.6 6.3A6 6 0 0 1 18 11.5" />
    </svg>
  );
}

export function IconBell(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

export function IconSignOut(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

/* ── F. Promo badges ────────────────────────────────────────────────── */

export function IconPromoTag(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
      <line x1="7" y1="7" x2="7.01" y2="7" />
    </svg>
  );
}

export function IconFlame(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M8.5 14.5A4.5 4.5 0 0 0 13 19a4.5 4.5 0 0 0 4.5-4.5c0-3-2-5-3.5-7.5C12.5 9 12 11 10.5 12c-1.5 1-2 1.5-2 2.5z" />
      <path d="M12 2c1 3.5 6 6 6 11a6 6 0 1 1-12 0c0-4 3.5-7.5 6-11z" />
    </svg>
  );
}
