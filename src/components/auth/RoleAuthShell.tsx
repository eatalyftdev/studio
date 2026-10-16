'use client';

import Link from 'next/link';
import Image from 'next/image';
import { SignupTrustNote } from '@/components/auth/SignupTrustNote';
import { CheckCircle2, Zap } from 'lucide-react';
import { PasswordRequirementsAlert } from '@/components/shadcn-space/alert/alert-01';
import { useState } from 'react';

export interface RoleConfig {
  label: string;
  emoji: string;
  color: string;
  tagline: string;
  features: string[];
  loginPath: string;
  signupPath: string;
  signupEnabled?: boolean;
}

/** Lighten a hex brand color toward white so small text on the dark auth
    shell still clears WCAG AA (4.5:1). `amount` 0–1; 0.45 is tuned so even
    deep indigo (#4f46e5) lands above the threshold on #030712. */
export function contrastOnTheme(hex: string, amount = 0.45): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export const ROLE_AUTH_CONFIG: Record<string, RoleConfig> = {
  user:     { label: 'Customer',      emoji: '🛍️',  color: '#ef4444', tagline: 'Order food, rides, services & more.',       features: ['Food & Parcel Delivery', 'Ride Hailing', 'Hotel & Home Services'], loginPath: '/user/login',     signupPath: '/user/signup',     signupEnabled: true },
  driver:   { label: 'Driver',        emoji: '🚗',  color: '#3b82f6', tagline: 'Drive, earn, and grow your income.',         features: ['Flexible Earnings', 'Real-Time Navigation', 'Instant Payouts'],        loginPath: '/driver/login',   signupPath: '/driver/signup',   signupEnabled: true },
  agent:    { label: 'Delivery Agent',emoji: '📦',  color: '#f97316', tagline: 'Deliver parcels & food across the city.',    features: ['Route Optimization', 'Earnings Tracker', 'Priority Jobs'],             loginPath: '/agent/login',    signupPath: '/agent/signup',    signupEnabled: true },
  vendor:   { label: 'Vendor',        emoji: '🍽️',  color: '#22c55e', tagline: 'Grow your restaurant or shop.',              features: ['Menu Management', 'Order Notifications', 'Revenue Analytics'],          loginPath: '/vendor/login',   signupPath: '/vendor/signup',   signupEnabled: true },
  handyman: { label: 'Handyman',      emoji: '🔧',  color: '#eab308', tagline: 'Find jobs & manage your schedule.',          features: ['Local Job Matching', 'Instant Booking', 'Secure Payments'],             loginPath: '/handyman/login', signupPath: '/handyman/signup', signupEnabled: true },
  nanny:    { label: 'Caregiver',     emoji: '👶',  color: '#ec4899', tagline: 'Connect with families who need you.',        features: ['Safe Booking System', 'Profile Verification', 'Flexible Hours'],        loginPath: '/nanny/login',    signupPath: '/nanny/signup',    signupEnabled: true },
  hotel:    { label: 'Hotel',         emoji: '🏨',  color: '#a855f7', tagline: 'Manage rooms and grow your business.',       features: ['Booking Management', 'Revenue Dashboard', 'Guest Insights'],            loginPath: '/hotel/login',    signupPath: '/hotel/signup',    signupEnabled: true },
  agency:   { label: 'Agency',        emoji: '🏢',  color: '#4f46e5', tagline: 'Manage fleet operations, bookings, and agency commissions.',         features: ['Sub-Agent Management', 'Commission Tracking', 'Bus Ticketing'],          loginPath: '/agency/login',   signupPath: '/agency/signup',   signupEnabled: true },
  dispatch: { label: 'Dispatcher',    emoji: '📡',  color: '#06b6d4', tagline: 'Oversee logistics and fleet operations.',    features: ['Fleet Monitoring', 'Real-Time Dispatch', 'Incident Reporting'],          loginPath: '/dispatch/login', signupPath: '/dispatch/signup', signupEnabled: false },
  creator:  { label: 'Creator',       emoji: '✨',  color: '#8b5cf6', tagline: 'Create content and grow your audience.',     features: ['Referral Earnings', 'Analytics Dashboard', 'Promo Codes'],              loginPath: '/creator/login',  signupPath: '/creator/signup',  signupEnabled: true },
  admin:    { label: 'Administrator', emoji: '⚡',  color: '#dc2626', tagline: 'Full system control at your command.',       features: ['System Analytics', 'User Management', 'Revenue Control'],              loginPath: '/admin/login',    signupPath: '/admin/signup',    signupEnabled: false },
  ledger:   { label: 'Accountant',    emoji: '📊',  color: '#14b8a6', tagline: 'Full financial visibility and reporting.',   features: ['Tax Reporting', 'Payroll Processing', 'Audit Logs'],                    loginPath: '/ledger/login',   signupPath: '/ledger/signup',   signupEnabled: false },
  station:  { label: 'Station Agent', emoji: '🚌',  color: '#4f46e5', tagline: 'Manage bus station operations.',             features: ['Ticket Management', 'Route Control', 'Commission Tracking'],            loginPath: '/station/login',  signupPath: '/station/signup',  signupEnabled: false },
  shop:     { label: 'Shop Owner',    emoji: '🛍️',  color: '#E31E24', tagline: 'Launch your shop and reach thousands of customers.', features: ['Product Catalog', 'Order Management', 'EataPay Wallet'],           loginPath: '/shop/login',     signupPath: '/shop/signup',     signupEnabled: true  },
  realtor:  { label: 'Realtor',       emoji: '🏠',  color: '#10B981', tagline: 'Publish listings, host viewings, earn trust.',            features: ['Listing Manager', 'Inquiry Inbox', 'Verified Badge'],                loginPath: '/realtor/login',  signupPath: '/signup',        signupEnabled: false },
};

interface RoleAuthShellProps {
  role: string;
  type: 'login' | 'signup';
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  /** Optional local hero photo behind the branding panel (next/image, with
      alt). When absent the panel keeps its role-color gradient treatment. */
  heroImage?: string;
  heroImageAlt?: string;
}

export function RoleAuthShell({ role, type, children, title, subtitle, heroImage, heroImageAlt }: RoleAuthShellProps) {
  const config = ROLE_AUTH_CONFIG[role] ?? ROLE_AUTH_CONFIG['user'];
  const { label, emoji, color, tagline, features, loginPath, signupPath, signupEnabled } = config;

  const altType = type === 'login' ? 'signup' : 'login';
  const altPath = type === 'login' ? signupPath : loginPath;
  const altLabel = type === 'login' ? 'Create account' : 'Sign in instead';

  return (
    <div className="min-h-screen flex bg-gray-950 font-sans">
      {/* ── Left branding panel ── */}
      <div
        className="hidden lg:flex lg:w-[42%] xl:w-[38%] flex-col relative overflow-hidden"
        style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${color} 18%, #030712) 0%, #030712 60%)` }}
      >
        {heroImage && (
          <>
            <Image
              src={heroImage}
              alt={heroImageAlt ?? `${label} portal`}
              fill
              priority={false}
              sizes="(min-width: 1024px) 40vw, 0px"
              className="absolute inset-0 h-full w-full object-cover opacity-40"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0"
              style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${color} 8%, transparent) 0%, rgba(3,7,18,0.88) 70%)` }}
            />
          </>
        )}
        {/* Decorative blob */}
        <div
          className="absolute -top-32 -left-32 w-96 h-96 rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{ background: color }}
        />
        <div
          className="absolute bottom-0 right-0 w-64 h-64 rounded-full opacity-10 blur-3xl pointer-events-none"
          style={{ background: color }}
        />

        {/* Logo */}
        <div className="relative z-10 p-8 xl:p-10">
          <Link href="/" className="flex items-center gap-2 group">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center shadow-lg"
              style={{ background: color }}
            >
              <Zap className="w-4 h-4 text-white" />
            </div>
            <span className="text-white font-black text-lg tracking-tight">EataLyft</span>
          </Link>
        </div>

        {/* Center content */}
        <div className="relative z-10 flex-1 flex flex-col justify-center px-8 xl:px-12 pb-12">
          {/* Role icon */}
          <div
            className="w-20 h-20 xl:w-24 xl:h-24 rounded-3xl flex items-center justify-center mb-6 shadow-2xl"
            style={{ background: `color-mix(in srgb, ${color} 25%, #111827)`, border: `1px solid color-mix(in srgb, ${color} 40%, transparent)` }}
          >
            <span className="text-4xl xl:text-5xl">{emoji}</span>
          </div>

          {/* Role title */}
          <div className="mb-2">
            <p className="text-xs font-bold uppercase tracking-widest mb-1" style={{ color: contrastOnTheme(color) }}>
              EataLyft
            </p>
            <h1 className="text-3xl xl:text-4xl font-black text-white leading-tight">
              {label}
            </h1>
          </div>

          {/* Tagline */}
          <p className="text-gray-400 text-sm xl:text-base leading-relaxed mb-8 max-w-xs">
            {tagline}
          </p>

          {/* Features */}
          <ul className="space-y-3">
            {features.map((f) => (
              <li key={f} className="flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 flex-shrink-0" style={{ color }} />
                <span className="text-gray-300 text-sm font-medium">{f}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Bottom link */}
        {(type === 'login' ? signupEnabled : true) && (
          <div className="relative z-10 p-8 xl:p-10 border-t border-white/5">
            <p className="text-gray-400 text-sm">
              {type === 'login' ? "Don't have an account? " : 'Already have an account? '}
              <Link
                href={altPath}
                className="font-semibold transition-colors"
                style={{ color: contrastOnTheme(color) }}
              >
                {altLabel} →
              </Link>
            </p>
          </div>
        )}
      </div>

      {/* ── Right form panel ── */}
      <div className="flex-1 flex flex-col min-h-screen">
        {/* Mobile header */}
        <div className="lg:hidden flex items-center justify-between px-6 py-4 border-b border-gray-800/60">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: color }}>
              <Zap className="w-3.5 h-3.5 text-white" />
            </div>
            <span className="text-white font-black text-base tracking-tight">EataLyft</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="text-xl">{emoji}</span>
            <span className="text-gray-300 text-sm font-semibold">{label}</span>
          </div>
        </div>

        {/* Form area */}
        <div className="flex-1 flex items-start lg:items-center justify-center px-6 py-8 lg:py-12 overflow-y-auto">
          <div className="w-full max-w-md">
            {/* Heading */}
            <div className="mb-8">
              <h2 className="text-2xl xl:text-3xl font-black text-white mb-2">
                {title ?? (type === 'login' ? `Sign in to ${label}` : `Create ${label} Account`)}
              </h2>
              <p className="text-gray-400 text-sm">
                {subtitle ?? (type === 'login' ? 'Enter your credentials to continue.' : 'Fill in your details to get started.')}
              </p>
            </div>

            {/* Form content */}
            {children}

            {/* Trust note on signup only (login has no new consent to give) */}
            {type === 'signup' && <SignupTrustNote />}

            {/* Mobile alt link */}
            {(type === 'login' ? signupEnabled : true) && (
              <div className="lg:hidden mt-6 text-center">
                <p className="text-gray-400 text-sm">
                  {type === 'login' ? "Don't have an account? " : 'Already have an account? '}
                  <Link
                    href={altPath}
                    className="font-semibold transition-colors"
                    style={{ color: contrastOnTheme(color) }}
                  >
                    {altLabel} →
                  </Link>
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthInput({
  icon: Icon,
  error,
  showPasswordRequirements = false,
  onChange,
  value,
  defaultValue,
  type,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  icon?: React.ComponentType<{ className?: string }>;
  error?: string;
  showPasswordRequirements?: boolean;
}) {
  const [passwordValue, setPasswordValue] = useState(String(value ?? defaultValue ?? ''));
  const isPasswordField = showPasswordRequirements && (type === 'password' || type === 'text');

  return (
    <div className="space-y-1.5">
      <div className="relative">
        {Icon && (
          <Icon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        )}
        <input
          {...props}
          type={type}
          value={value}
          defaultValue={defaultValue}
          onChange={(event) => {
            if (isPasswordField) setPasswordValue(event.target.value);
            onChange?.(event);
          }}
          className={[
            'w-full h-12 rounded-xl border bg-gray-900/60 text-white placeholder-gray-500 text-sm transition-all outline-none',
            'focus:border-gray-500 focus:ring-2 focus:ring-white/10',
            Icon ? 'pl-10 pr-4' : 'px-4',
            error ? 'border-red-500' : 'border-gray-700/60',
            props.className ?? '',
          ].join(' ')}
        />
      </div>
      {error && <p className="text-red-400 text-xs ml-1">{error}</p>}
      {isPasswordField && <PasswordRequirementsAlert password={passwordValue} className="border-gray-700/60 bg-gray-900/60 text-white" />}
    </div>
  );
}

export function AuthButton({
  loading,
  children,
  color,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  color?: string;
}) {
  return (
    <button
      {...props}
      disabled={loading || props.disabled}
      className={[
        'w-full h-12 rounded-xl font-bold text-white text-sm transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2',
        props.className ?? '',
      ].join(' ')}
      style={{ background: color ?? '#ef4444', ...props.style }}
    >
      {loading ? (
        <>
          <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Processing...
        </>
      ) : children}
    </button>
  );
}

export function AuthSelect({
  error,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { error?: string }) {
  return (
    <div className="space-y-1.5">
      <select
        {...props}
        className={[
          'w-full h-12 rounded-xl border bg-gray-900/60 text-white placeholder-gray-500 text-sm px-4 transition-all outline-none appearance-none',
          'focus:border-gray-500 focus:ring-2 focus:ring-white/10',
          error ? 'border-red-500' : 'border-gray-700/60',
          props.className ?? '',
        ].join(' ')}
      >
        {children}
      </select>
      {error && <p className="text-red-400 text-xs ml-1">{error}</p>}
    </div>
  );
}
