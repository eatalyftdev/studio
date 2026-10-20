'use client';

import Image from 'next/image';
import Link from 'next/link';
import React, { useEffect, useId, useState } from 'react';
import { useTheme } from 'next-themes';
import { Check, Languages, Moon, Sun } from 'lucide-react';
import { SignupTrustNote } from '@/components/auth/SignupTrustNote';
import { PasswordRequirementsAlert } from '@/components/shadcn-space/alert/alert-01';
import { useTranslation } from '@/lib/i18n';
import { ROLE_CONFIG, type EatalyftRole } from '@/lib/auth/role-config';
import { canonicalRole } from '@/lib/auth/role-canonical';

const PORTAL_KEY: Record<string, string> = {
  customer: 'customer',
  sub_agent: 'station',
  accountant: 'ledger',
  support: 'admin',
  shop: 'vendor',
  store: 'vendor',
  influencer: 'creator',
  hotel_manager: 'hotel',
  agency_manager: 'agency',
  agency_owner: 'agency',
  owner: 'realtor',
};

function portalKey(role: string): string {
  const canonical = canonicalRole(role);
  return PORTAL_KEY[canonical] ?? canonical;
}

export interface RoleConfig {
  label: string;
  color: string;
  tagline: string;
  features: string[];
  loginPath: string;
  signupPath: string | null;
  signupEnabled: boolean;
}

type LocalizedCopy = {
  label: string;
  tagline: string;
  features: [string, string, string];
};

const ROLE_COPY: Record<string, { en: LocalizedCopy; fr: LocalizedCopy }> = {
  customer: {
    en: { label: 'Customer', tagline: 'Rides, food, parcels and home services in one place.', features: ['Book a ride in seconds', 'Track every delivery', 'Pay with EataPay'] },
    fr: { label: 'Client', tagline: 'Trajets, repas, colis et services à domicile au même endroit.', features: ['Réservez un trajet en quelques secondes', 'Suivez chaque livraison', 'Payez avec EataPay'] },
  },
  admin: {
    en: { label: 'Administrator', tagline: 'Operate the platform with a clear, audited view.', features: ['Role-based access', 'Audit-ready actions', 'Live system health'] },
    fr: { label: 'Administrateur', tagline: 'Pilotez la plateforme avec une vue claire et auditable.', features: ['Accès par rôle', 'Actions auditables', 'État du système en direct'] },
  },
  superadmin: {
    en: { label: 'Super Admin', tagline: 'Full control, with every action on the record.', features: ['Organisation-wide access', 'Security controls', 'Complete audit trail'] },
    fr: { label: 'Super administrateur', tagline: 'Contrôle total, chaque action enregistrée.', features: ['Accès à toute l’organisation', 'Contrôles de sécurité', 'Piste d’audit complète'] },
  },
  vendor: {
    en: { label: 'Vendor', tagline: 'Run your shop, menu and orders from one dashboard.', features: ['Menu and stock controls', 'Order notifications', 'Daily revenue'] },
    fr: { label: 'Vendeur', tagline: 'Gérez votre boutique, votre menu et vos commandes au même endroit.', features: ['Gestion du menu et du stock', 'Notifications de commande', 'Revenus quotidiens'] },
  },
  driver: {
    en: { label: 'Driver', tagline: 'Accept trips, manage your vehicle and track earnings.', features: ['Trip requests nearby', 'Navigation built in', 'Weekly earnings'] },
    fr: { label: 'Chauffeur', tagline: 'Acceptez des trajets, gérez votre véhicule et suivez vos gains.', features: ['Demandes de trajet à proximité', 'Navigation intégrée', 'Gains hebdomadaires'] },
  },
  agent: {
    en: { label: 'Delivery Agent', tagline: 'Deliver parcels and food across your zone.', features: ['Route-based jobs', 'Live delivery status', 'Earnings per trip'] },
    fr: { label: 'Agent de livraison', tagline: 'Livrez colis et repas dans votre zone.', features: ['Missions par itinéraire', 'Statut de livraison en direct', 'Gains par trajet'] },
  },
  staff: {
    en: { label: 'Staff', tagline: 'Support customers and keep daily operations moving.', features: ['Shared inbox', 'Order lookup', 'Escalation tools'] },
    fr: { label: 'Équipe', tagline: 'Accompagnez les clients et fluidifiez les opérations quotidiennes.', features: ['Boîte de réception partagée', 'Recherche de commande', 'Outils d’escalade'] },
  },
  hotel: {
    en: { label: 'Hotel', tagline: 'Manage rooms, rates and guest bookings.', features: ['Room inventory', 'Booking calendar', 'Guest messages'] },
    fr: { label: 'Hôtel', tagline: 'Gérez chambres, tarifs et réservations.', features: ['Inventaire des chambres', 'Calendrier des réservations', 'Messages des clients'] },
  },
  handyman: {
    en: { label: 'Handyman', tagline: 'Win local jobs and manage your schedule.', features: ['Verified profile', 'Job requests', 'Secure payouts'] },
    fr: { label: 'Artisan', tagline: 'Obtenez des missions locales et gérez votre planning.', features: ['Profil vérifié', 'Demandes de mission', 'Paiements sécurisés'] },
  },
  bus_operator: {
    en: { label: 'Bus Operator', tagline: 'Run routes, stations and fleet operations.', features: ['Fleet overview', 'Station controls', 'Ticket revenue'] },
    fr: { label: 'Transporteur', tagline: 'Gérez lignes, gares et opérations de flotte.', features: ['Vue de la flotte', 'Contrôles des gares', 'Revenus des billets'] },
  },
  store: {
    en: { label: 'Store', tagline: 'Run your shop, menu and orders from one dashboard.', features: ['Menu and stock controls', 'Order notifications', 'Daily revenue'] },
    fr: { label: 'Boutique', tagline: 'Gérez votre boutique, votre menu et vos commandes au même endroit.', features: ['Gestion du menu et du stock', 'Notifications de commande', 'Revenus quotidiens'] },
  },
  creator: {
    en: { label: 'Creator', tagline: 'Grow referrals and track creator earnings.', features: ['Referral links', 'Campaign analytics', 'Payout history'] },
    fr: { label: 'Créateur', tagline: 'Développez vos parrainages et suivez vos gains.', features: ['Liens de parrainage', 'Analyses de campagne', 'Historique des paiements'] },
  },
  nanny: {
    en: { label: 'Caregiver', tagline: 'Connect with families and manage care bookings.', features: ['Verified profile', 'Family requests', 'Flexible hours'] },
    fr: { label: 'Nounou', tagline: 'Connectez-vous aux familles et gérez vos réservations.', features: ['Profil vérifié', 'Demandes des familles', 'Horaires flexibles'] },
  },
  dispatch: {
    en: { label: 'Dispatcher', tagline: 'Coordinate drivers, agents and live incidents.', features: ['Live fleet map', 'Incident queue', 'Shift handover'] },
    fr: { label: 'Répartiteur', tagline: 'Coordonnez chauffeurs, agents et incidents en direct.', features: ['Carte de flotte en direct', 'File des incidents', 'Passation de service'] },
  },
  agency: {
    en: { label: 'Agency', tagline: 'Manage fleet operations, stations and commissions.', features: ['Station network', 'Commission tracking', 'Trip oversight'] },
    fr: { label: 'Agence', tagline: 'Gérez les opérations de flotte, les gares et les commissions.', features: ['Réseau de gares', 'Suivi des commissions', 'Supervision des trajets'] },
  },
  station: {
    en: { label: 'Station Agent', tagline: 'Run station boarding, tickets and departures.', features: ['Scan tickets', 'Manage departures', 'Station reports'] },
    fr: { label: 'Agent de gare', tagline: 'Gérez l’embarquement, les billets et les départs.', features: ['Scanner les billets', 'Gérer les départs', 'Rapports de gare'] },
  },
  ledger: {
    en: { label: 'Accountant', tagline: 'Review payments, payouts and reconciliations.', features: ['Ledger views', 'Payout controls', 'Audit trail'] },
    fr: { label: 'Comptable', tagline: 'Contrôlez paiements, versements et rapprochements.', features: ['Vues du grand livre', 'Contrôles des paiements', 'Piste d’audit'] },
  },
  realtor: {
    en: { label: 'Realtor', tagline: 'Publish listings and manage buyer enquiries.', features: ['Listing manager', 'Viewing requests', 'Verified profile'] },
    fr: { label: 'Agent immobilier', tagline: 'Publiez des annonces et gérez les demandes des acheteurs.', features: ['Gestion des annonces', 'Demandes de visite', 'Profil vérifié'] },
  },
  owner: {
    en: { label: 'Property Owner', tagline: 'Publish listings and manage buyer enquiries.', features: ['Listing manager', 'Viewing requests', 'Verified profile'] },
    fr: { label: 'Propriétaire', tagline: 'Publiez des annonces et gérez les demandes des acheteurs.', features: ['Gestion des annonces', 'Demandes de visite', 'Profil vérifié'] },
  },
};

const ROLE_COLORS: Record<string, string> = {
  customer: '#DC2626',
  admin: '#DC2626',
  superadmin: '#DC2626',
  vendor: '#15803D',
  driver: '#1D4ED8',
  agent: '#C2410C',
  staff: '#0F766E',
  hotel: '#7E22CE',
  handyman: '#B45309',
  bus_operator: '#4338CA',
  store: '#15803D',
  creator: '#6D28D9',
  nanny: '#BE185D',
  dispatch: '#0E7490',
  agency: '#4338CA',
  station: '#4338CA',
  ledger: '#0F766E',
  realtor: '#047857',
  owner: '#047857',
};

const HERO_BY_ROLE: Record<string, string> = {
  customer: 'user',
  admin: 'admin',
  superadmin: 'admin',
  vendor: 'vendor',
  store: 'vendor',
  driver: 'agent',
  agent: 'agent',
  staff: 'ops',
  hotel: 'hotel',
  handyman: 'handyman',
  bus_operator: 'agency',
  agency: 'agency',
  station: 'station',
  creator: 'creator',
  nanny: 'nanny',
  dispatch: 'ops',
  ledger: 'ops',
  realtor: 'realtor',
  owner: 'realtor',
};

const SIGNUP_DISABLED = new Set([
  'admin',
  'superadmin',
  'staff',
  'driver',
  'dispatch',
  'ledger',
  'station',
  'realtor',
  'owner',
]);

function copyFor(role: string) {
  const canonical = portalKey(role);
  return ROLE_COPY[canonical] ?? ROLE_COPY.customer;
}

export function getRoleAuthConfig(role: string): RoleConfig {
  const canonical = portalKey(role) || 'customer';
  const entry = ROLE_CONFIG[canonical as EatalyftRole] ?? ROLE_CONFIG.customer;
  const copy = copyFor(canonical).en;
  return {
    label: copy.label,
    color: ROLE_COLORS[canonical] ?? ROLE_COLORS.customer,
    tagline: copy.tagline,
    features: [...copy.features],
    loginPath: entry.loginPath,
    signupPath: entry.signupPath,
    signupEnabled: Boolean(entry.signupPath) && !SIGNUP_DISABLED.has(canonical),
  };
}

export const ROLE_AUTH_CONFIG: Record<string, RoleConfig> = Object.fromEntries(
  Object.keys(ROLE_CONFIG)
    .concat(['user', 'shop', 'influencer'])
    .map((role) => [role, getRoleAuthConfig(role)]),
);

function heroFor(role: string): string {
  const canonical = portalKey(role) || 'customer';
  return `/auth-assets/heroes/hero-${HERO_BY_ROLE[canonical] ?? 'user'}.svg`;
}

function ShellControls() {
  const { setTheme } = useTheme();
  const { language, setLanguage } = useTranslation();
  const [mounted, setMounted] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setMounted(true);
    setDark(document.documentElement.classList.contains('dark'));
  }, []);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const nextLanguage = language === 'fr' ? 'en' : 'fr';
  const toggleTheme = () => {
    const next = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
    setTheme(next ? 'dark' : 'light');
    setDark(next);
  };

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
        className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-background/80 text-muted-foreground backdrop-blur transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {mounted && dark ? <Sun className="size-4" aria-hidden="true" /> : <Moon className="size-4" aria-hidden="true" />}
      </button>
      <button
        type="button"
        onClick={() => setLanguage(nextLanguage)}
        aria-label={language === 'fr' ? 'Passer en anglais' : 'Switch to French'}
        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-background/80 px-3 text-xs font-semibold text-muted-foreground backdrop-blur transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Languages className="size-4" aria-hidden="true" />
        {language === 'fr' ? 'FR' : 'EN'}
      </button>
    </div>
  );
}

interface RoleAuthShellProps {
  role: string;
  type: 'login' | 'signup' | 'forgot';
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  heroImage?: string;
  heroImageAlt?: string;
}

export function RoleAuthShell({
  role,
  type,
  children,
  title,
  subtitle,
  heroImage,
  heroImageAlt,
}: RoleAuthShellProps) {
  const { language } = useTranslation();
  const isFr = language === 'fr';
  const canonical = portalKey(role) || 'customer';
  const config = getRoleAuthConfig(role);
  const copy = copyFor(role)[isFr ? 'fr' : 'en'];
  const text = isFr
    ? {
        kicker: type === 'forgot' ? 'Récupération' : type === 'login' ? 'Bon retour' : 'Créez votre compte',
        title: type === 'forgot'
          ? 'Mot de passe oublié'
          : type === 'login'
            ? (canonical === 'customer' ? 'Connexion à votre compte' : `Connexion ${copy.label}`)
            : `Créer un compte ${copy.label}`,
        subtitle: type === 'forgot'
          ? 'Indiquez l’adresse e-mail de votre compte et nous vous enverrons un lien sécurisé.'
          : type === 'login'
            ? 'Utilisez l’e-mail et le mot de passe associés à votre compte.'
            : 'Dites-nous qui vous êtes. Cela prend environ une minute.',
        altPrefix: type === 'login' ? 'Nouveau sur EataLyft ?' : 'Vous avez déjà un compte ?',
        altCta: type === 'login' ? 'Créer un compte' : 'Se connecter',
        back: 'Retour à EataLyft',
      }
    : {
        kicker: type === 'forgot' ? 'Account recovery' : type === 'login' ? 'Welcome back' : 'Create your account',
        title: type === 'forgot'
          ? 'Forgot your password?'
          : type === 'login'
            ? (canonical === 'customer' ? 'Sign in to your account' : `Sign in to ${copy.label}`)
            : (canonical === 'customer' ? `Create your ${copy.label} account` : `Join as ${copy.label}`),
        subtitle: type === 'forgot'
          ? 'Enter the email linked to your account and we will send a secure reset link.'
          : type === 'login'
            ? 'Use the email and password linked to your account.'
            : 'Tell us who you are. It takes about a minute.',
        altPrefix: type === 'login' ? 'New to EataLyft?' : 'Already have an account?',
        altCta: type === 'login' ? 'Create an account' : 'Sign in',
        back: 'Back to EataLyft',
      };
  const altPath = type === 'login' ? config.signupPath : config.loginPath;
  const showAlt = type !== 'forgot' && Boolean(altPath) && (type === 'login' ? config.signupEnabled : true);
  const image = heroImage ?? heroFor(role);
  const imageAlt = heroImage ? (heroImageAlt ?? '') : '';

  return (
    <div
      className="min-h-dvh bg-background text-foreground"
      style={{ '--auth-accent': config.color } as React.CSSProperties}
    >
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[55%_45%]">
        <div className="relative h-[148px] overflow-hidden bg-[#0A0A0A] md:h-[180px] lg:hidden">
          <Image
            src={image}
            alt={imageAlt}
            fill
            priority
            unoptimized
            sizes="100vw"
            className="object-cover object-top"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#080809] via-[#080809]/20 to-transparent" aria-hidden="true" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-5">
            <Link href="/" className="flex items-center gap-2 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
              <span className="grid size-8 place-items-center rounded-xl bg-primary text-sm font-bold text-primary-foreground">E</span>
              <span className="text-lg font-semibold tracking-tight">EataLyft</span>
            </Link>
            <span className="rounded-full border border-white/15 bg-black/30 px-3 py-1 text-xs font-medium text-white/80 backdrop-blur">
              {copy.label}
            </span>
          </div>
        </div>

        <div className="hidden lg:sticky lg:top-0 lg:block lg:h-dvh lg:self-start">
        <aside className="relative h-full overflow-hidden bg-[#080809]">
          <Image
            src={image}
            alt={imageAlt}
            fill
            priority
            unoptimized
            sizes="55vw"
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070708] via-[#070708]/35 to-transparent" aria-hidden="true" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070708]/35 via-transparent to-transparent" aria-hidden="true" />

          <div className="relative z-10 flex h-full flex-col justify-between p-10 xl:p-14">
            <Link href="/" className="flex w-fit items-center gap-2.5 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70">
              <span className="grid size-9 place-items-center rounded-xl bg-primary text-base font-bold text-primary-foreground">E</span>
              <span className="text-xl font-semibold tracking-tight">EataLyft</span>
            </Link>

            <div className="max-w-[470px] pb-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white/85 backdrop-blur">
                <span className="size-1.5 rounded-full" style={{ backgroundColor: config.color }} aria-hidden="true" />
                {copy.label}
              </span>
              <h1 className="mt-6 text-[clamp(2.4rem,3.5vw,4rem)] font-semibold leading-[1.04] tracking-[-0.04em] text-white">
                {copy.tagline}
              </h1>
              <ul className="mt-8 space-y-3">
                {copy.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-3 text-sm text-white/75">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10">
                      <Check className="size-3 text-white" aria-hidden="true" />
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>
            </div>

            <p className="text-xs text-white/45">© {new Date().getFullYear()} EataLyft Technologies</p>
          </div>
        </aside>
        </div>

        <section className="relative flex min-h-dvh flex-col bg-background bg-[url('/auth-assets/bg-form-light.svg')] bg-cover bg-center dark:bg-[url('/auth-assets/bg-form-dark.svg')]">
          <header className="flex items-center justify-between gap-4 px-5 pb-2 pt-5 sm:px-8 lg:px-10 lg:pt-8">
            <Link href="/" className="hidden items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground lg:flex">
              {text.back}
            </Link>
            <div className="ms-auto">
              <ShellControls />
            </div>
          </header>

          <main className="auth-form-main flex flex-1 items-start justify-center px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-6 sm:px-8 md:items-center lg:px-10 lg:py-10">
            <div className="w-full max-w-[440px] animate-in fade-in slide-in-from-bottom-2 duration-500 motion-reduce:animate-none">
              <div className="mb-7">
                <p className="text-xs font-semibold text-muted-foreground">
                  {text.kicker}
                </p>
                <h2 className="mt-2 text-[clamp(1.75rem,2.4vw,2.35rem)] font-semibold leading-tight tracking-[-0.03em] text-foreground">
                  {title ?? text.title}
                </h2>
                <p className="mt-2 max-w-[38ch] text-sm leading-6 text-muted-foreground">
                  {subtitle ?? text.subtitle}
                </p>
              </div>

              {children}

              {type === 'signup' && <SignupTrustNote />}

              {showAlt && (
                <p className="mt-7 text-sm text-muted-foreground">
                  {text.altPrefix}{' '}
                  <Link href={altPath!} className="font-semibold text-brand-red-text underline-offset-4 hover:underline">
                    {text.altCta}
                  </Link>
                </p>
              )}
            </div>
          </main>
        </section>
      </div>
    </div>
  );
}

type AuthInputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  icon?: React.ComponentType<{ className?: string }>;
  error?: string;
  showPasswordRequirements?: boolean;
};

export const AuthInput = React.forwardRef<HTMLInputElement, AuthInputProps>(function AuthInput(
  {
    icon: Icon,
    error,
    showPasswordRequirements = false,
    onChange,
    value,
    defaultValue,
    type,
    id,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = error ? `${inputId}-error` : undefined;
  const [passwordValue, setPasswordValue] = useState(String(value ?? defaultValue ?? ''));
  const isPasswordField = showPasswordRequirements && (type === 'password' || type === 'text');
  const controlled = value !== undefined;

  return (
    <div className="space-y-1.5">
      <div className="relative">
        {Icon && (
          <Icon className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        )}
        <input
          {...props}
          ref={ref}
          id={inputId}
          type={type}
          value={controlled ? value : undefined}
          defaultValue={controlled ? undefined : defaultValue}
          aria-invalid={error ? true : undefined}
          aria-describedby={[props['aria-describedby'], errorId].filter(Boolean).join(' ') || undefined}
          onChange={(event) => {
            if (isPasswordField) setPasswordValue(event.target.value);
            onChange?.(event);
          }}
          className={[
            'h-12 w-full rounded-xl border bg-background/85 text-sm text-foreground shadow-sm outline-none transition-colors placeholder:text-muted-foreground/70',
            'focus:border-ring focus:ring-2 focus:ring-ring/25',
            Icon ? 'ps-10 pe-4' : 'px-4',
            error ? 'border-destructive' : 'border-border',
            props.className ?? '',
          ].join(' ')}
        />
      </div>
      {error && (
        <p id={errorId} className="ms-1 text-xs text-destructive">
          {error}
        </p>
      )}
      {isPasswordField && (
        <PasswordRequirementsAlert password={passwordValue} />
      )}
    </div>
  );
});

export function AuthButton({
  loading,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean;
  color?: string;
}) {
  const { t } = useTranslation();

  return (
    <button
      {...props}
      disabled={loading || props.disabled}
      className={[
        'flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60',
        props.className ?? '',
      ].join(' ')}
    >
      {loading ? (
        <>
          <svg className="size-4 animate-spin" fill="none" viewBox="0 0 24 24" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          {t('auth_working')}
        </>
      ) : children}
    </button>
  );
}

type AuthSelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & { error?: string };

export const AuthSelect = React.forwardRef<HTMLSelectElement, AuthSelectProps>(function AuthSelect(
  { error, children, id, ...props },
  ref,
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const errorId = error ? `${selectId}-error` : undefined;

  return (
    <div className="space-y-1.5">
      <select
        {...props}
        ref={ref}
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={[props['aria-describedby'], errorId].filter(Boolean).join(' ') || undefined}
        className={[
          'h-12 w-full appearance-none rounded-xl border border-border bg-background/85 px-4 text-sm text-foreground shadow-sm outline-none transition-colors',
          'focus:border-ring focus:ring-2 focus:ring-ring/25',
          error ? 'border-destructive' : '',
          props.className ?? '',
        ].join(' ')}
      >
        {children}
      </select>
      {error && (
        <p id={errorId} className="ms-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
});
