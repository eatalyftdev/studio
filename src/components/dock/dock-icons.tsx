'use client';

/**
 * Floating dock icons — straight from the asset pack
 * (`public/dashboard-assets/icons/`), as React components.
 * Outline set for inactive tabs, duotone (fill-opacity .22) for the active
 * bubble. Props match the lucide shape (size/strokeWidth/className).
 */

interface IconProps {
  size?: number | string;
  strokeWidth?: number | string;
  className?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
}

function base({ size = 24, strokeWidth = 1.75, className, ...rest }: IconProps) {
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

function duo() {
  return { fill: 'currentColor' as const, fillOpacity: '.22' as const };
}

export function DockHome(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M4 10.2 12 3.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 0 1 4 19z" />
    </svg>
  );
}

export function DockBoxo(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path d="M8 4h8l-4 7z" />
      <path d="M12 4v7M8 11h8" strokeWidth={2} />
      <circle cx="12" cy="4" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function DockServices(p: IconProps) {
  return (
    <svg {...base(p)}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </svg>
  );
}

export function DockWallet(p: IconProps) {
  return (
    <svg {...base(p)}>
      <rect x="3" y="6.5" width="18" height="13" rx="3" />
      <path d="M6.5 6.5 15.6 4a1 1 0 0 1 1.4 1v1.5" />
      <path d="M21 12.4h-4.2a2.1 2.1 0 0 0 0 4.2H21" />
      <circle cx="16.9" cy="14.5" r=".7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function DockActivity(p: IconProps) {
  return (
    <svg {...base(p)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.6V12l3.1 2" />
    </svg>
  );
}

export function DockProfile(p: IconProps) {
  return (
    <svg {...base(p)}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.3 18.3c1.3-2.3 3.4-3.5 5.7-3.5s4.4 1.2 5.7 3.5" />
    </svg>
  );
}

export function DockHomeActive(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path {...duo()} d="M4 10.2 12 3.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5H15v-5.5H9v5.5H5.5A1.5 1.5 0 0 1 4 19z" />
    </svg>
  );
}

export function DockBoxoActive(p: IconProps) {
  return (
    <svg {...base(p)}>
      <path {...duo()} d="M8 4h8l-4 7z" />
      <path {...duo()} d="M12 4v7M8 11h8" />
      <circle cx="12" cy="4" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function DockServicesActive(p: IconProps) {
  return (
    <svg {...base(p)}>
      <rect {...duo()} x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect {...duo()} x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect {...duo()} x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect {...duo()} x="13.5" y="13.5" width="7" height="7" rx="2" />
    </svg>
  );
}

export function DockWalletActive(p: IconProps) {
  return (
    <svg {...base(p)}>
      <rect {...duo()} x="3" y="6.5" width="18" height="13" rx="3" />
      <path d="M6.5 6.5 15.6 4a1 1 0 0 1 1.4 1v1.5" />
      <path d="M21 12.4h-4.2a2.1 2.1 0 0 0 0 4.2H21" />
      <circle cx="16.9" cy="14.5" r=".7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function DockActivityActive(p: IconProps) {
  return (
    <svg {...base(p)}>
      <circle {...duo()} cx="12" cy="12" r="8.5" />
      <path d="M12 7.6V12l3.1 2" />
    </svg>
  );
}

export function DockProfileActive(p: IconProps) {
  return (
    <svg {...base(p)}>
      <circle {...duo()} cx="12" cy="12" r="9" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.3 18.3c1.3-2.3 3.4-3.5 5.7-3.5s4.4 1.2 5.7 3.5" />
    </svg>
  );
}
