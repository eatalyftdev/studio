'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ROLE_META, ROLE_FIELDS } from '@/lib/auth/roles';
import type { Role } from '@/lib/auth/roles';
import { SignupFormField } from '@/components/auth/SignupFormField';
import '@/styles/auth.css';

// ─── Zod schemas ──────────────────────────────────────────────────────────────
// IMPORTANT: keep baseObject separate from baseSchema so .extend() works.
// .refine() returns ZodEffects which has no .extend() method.

const baseObject = z.object({
  full_name:        z.string().min(2, 'Name must be at least 2 characters'),
  email:            z.string().email('Enter a valid email address'),
  phone:            z.string().regex(/^\+?[1-9]\d{7,14}$/, 'Enter a valid phone number (e.g. +237XXXXXXXXX)'),
  password:         z.string().min(8, 'Password must be at least 8 characters'),
  confirm_password: z.string(),
  terms:            z.boolean().refine(v => v === true, 'You must accept the terms'),
});

const roleExtensions: Partial<Record<Role, z.ZodRawShape>> = {
  vendor: {
    business_name: z.string().min(2, 'Business name required'),
    business_type: z.string().min(1, 'Business type required'),
    address:       z.string().min(5, 'Address required'),
    city:          z.string().min(2, 'City required'),
    description:   z.string().optional(),
  },
  driver: {
    vehicle_type:  z.string().min(1, 'Vehicle type required'),
    vehicle_plate: z.string().min(2, 'Plate number required'),
    vehicle_make:  z.string().optional(),
    id_number:     z.string().min(4, 'ID number required'),
    city:          z.string().min(2, 'City required'),
  },
  agent: {
    station:   z.string().min(2, 'Station required'),
    city:      z.string().min(2, 'City required'),
    id_number: z.string().min(4, 'ID number required'),
  },
  creator: {
    username:      z.string().min(2, 'Username required'),
    platform:      z.string().min(1, 'Platform required'),
    audience_size: z.string().optional(),
    referral_code: z.string().optional(),
  },
  handyman: {
    services:       z.string().min(1, 'Service required'),
    experience_yrs: z.coerce.number().min(0, 'Experience required'),
    rate_per_hour:  z.coerce.number().min(1, 'Rate required'),
    city:           z.string().min(2, 'City required'),
  },
  dispatch: {
    employee_id: z.string().optional(),
    department:  z.string().min(1, 'Department required'),
  },
  ledger: {
    employee_id: z.string().optional(),
    department:  z.string().min(1, 'Department required'),
  },
  admin: {
    admin_code: z.string().min(4, 'Access code required'),
    department: z.string().min(1, 'Department required'),
  },
};

function buildSchema(role: Role) {
  // Extend the base object FIRST (while it's still a ZodObject), then refine.
  const ext = roleExtensions[role];
  const extended = ext ? baseObject.extend(ext) : baseObject;
  return extended.refine(d => d.password === d.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  });
}

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  role: Role;
}

type RefStatus = 'idle' | 'checking' | 'valid' | 'invalid';

export default function RoleSignupForm({ role }: Props) {
  const meta         = ROLE_META[role];
  const extraFields  = ROLE_FIELDS[role];
  const router       = useRouter();
  const searchParams = useSearchParams();

  const [apiError,         setApiError]         = useState('');
  const [submitting,       setSubmitting]       = useState(false);
  const [showPw,           setShowPw]           = useState(false);
  const [showCPw,          setShowCPw]          = useState(false);
  const [referralCode,     setReferralCode]     = useState('');
  const [refStatus,        setRefStatus]        = useState<RefStatus>('idle');
  const [refCreatorName,   setRefCreatorName]   = useState('');
  const [refCreatorId,     setRefCreatorId]     = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-fill referral code from ?ref= URL param on mount
  useEffect(() => {
    const ref = searchParams.get('ref');
    if (ref) {
      setReferralCode(ref.toUpperCase());
      validateReferralCode(ref.toUpperCase());
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function validateReferralCode(code: string) {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed || trimmed.length < 3) {
      setRefStatus('idle');
      setRefCreatorName('');
      setRefCreatorId('');
      return;
    }
    setRefStatus('checking');
    try {
      const res  = await fetch(`/api/auth/validate-referral?code=${encodeURIComponent(trimmed)}`);
      const json = await res.json();
      if (json.valid) {
        setRefStatus('valid');
        setRefCreatorName(json.creatorName || 'a creator');
        setRefCreatorId(json.creatorId || '');
      } else {
        setRefStatus('invalid');
        setRefCreatorName('');
        setRefCreatorId('');
      }
    } catch {
      setRefStatus('idle');
    }
  }

  function handleReferralChange(e: React.ChangeEvent<HTMLInputElement>) {
    const val = e.target.value.toUpperCase();
    setReferralCode(val);
    setRefStatus('idle');
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => validateReferralCode(val), 600);
  }

  const schema = buildSchema(role);
  type FormData = z.infer<typeof schema>;

  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  async function onSubmit(data: FormData) {
    setSubmitting(true);
    setApiError('');
    try {
      const payload: Record<string, unknown> = { ...data, role };
      if (refStatus === 'valid' && referralCode) {
        payload.referred_by_code = referralCode.trim().toUpperCase();
      }
      const res = await fetch('/api/auth/signup', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        setApiError(json.error ?? 'Something went wrong. Please try again.');
        return;
      }
      router.push(json.redirectTo ?? `/${role}/dashboard`);
    } catch {
      setApiError('Network error. Please check your connection.');
    } finally {
      setSubmitting(false);
    }
  }

  // ── CSS var style applied to wrapper ───────────────────────────────────────
  const themeVars = {
    '--color-bg':     meta.bg,
    '--color-accent': meta.accent,
  } as React.CSSProperties;

  const inputStyle: React.CSSProperties = {
    width: '100%',
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 8,
    padding: '0 1rem',
    height: 44,
    color: '#fff',
    fontSize: '0.95rem',
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: 'inherit',
    transition: 'border-color 0.15s',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '0.75rem',
    fontWeight: 500,
    color: 'rgba(255,255,255,0.55)',
    marginBottom: '0.35rem',
    marginTop: '1.1rem',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
  };

  const errorStyle: React.CSSProperties = {
    fontSize: '0.78rem',
    color: '#f87171',
    marginTop: '0.25rem',
  };

  return (
    <div className="auth-screen" style={themeVars}>
      {/* ── Left branding panel ────────────────────────────────────────────── */}
      <div className="auth-left">
        <div className="role-icon">{meta.icon}</div>
        <h1 className="role-title">
          EataLyft<br />
          <span>{meta.label}</span>
        </h1>
        <p className="role-tagline">{meta.tagline}</p>
        <ul className="role-features">
          {meta.features.map(f => <li key={f}>{f}</li>)}
        </ul>
      </div>

      {/* ── Right form panel ───────────────────────────────────────────────── */}
      <div className="auth-right">
        <div className="auth-card">
          <h2>Create your {meta.label} account</h2>
          <p className="auth-sub">
            Already have one?{' '}
            <Link href={`/${role}/login`} style={{ color: meta.accent, textDecoration: 'none', fontWeight: 600 }}>
              Log in →
            </Link>
          </p>

          {/* Admin warning banner */}
          {role === 'admin' && (
            <div style={{
              background: 'rgba(239,68,68,0.1)',
              border: '1px solid rgba(239,68,68,0.3)',
              borderRadius: 8,
              padding: '0.6rem 0.9rem',
              marginBottom: '0.5rem',
              fontSize: '0.82rem',
              color: '#fca5a5',
            }}>
              ⚠️ Admin accounts require platform-owner verification and an access code.
            </div>
          )}

          {/* API error banner */}
          {apiError && (
            <div className="auth-error" style={{ marginTop: 0, marginBottom: '0.5rem' }}>
              {apiError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            {/* ── Base fields ──────────────────────────────────────────────── */}
            <label style={labelStyle}>Full Name <span style={{ color: meta.accent }}>*</span></label>
            <input {...register('full_name')} type="text" placeholder="Jean-Paul Mbe" style={{ ...inputStyle, borderColor: errors.full_name ? '#ef4444' : 'rgba(255,255,255,0.12)' }} autoComplete="name" />
            {errors.full_name && <p style={errorStyle}>{errors.full_name.message as string}</p>}

            <label style={labelStyle}>Email Address <span style={{ color: meta.accent }}>*</span></label>
            <input {...register('email')} type="email" placeholder="name@example.com" style={{ ...inputStyle, borderColor: errors.email ? '#ef4444' : 'rgba(255,255,255,0.12)' }} autoComplete="email" />
            {errors.email && <p style={errorStyle}>{errors.email.message as string}</p>}

            <label style={labelStyle}>Phone Number <span style={{ color: meta.accent }}>*</span></label>
            <input {...register('phone')} type="tel" placeholder="+237XXXXXXXXX" style={{ ...inputStyle, borderColor: errors.phone ? '#ef4444' : 'rgba(255,255,255,0.12)' }} autoComplete="tel" />
            {errors.phone && <p style={errorStyle}>{errors.phone.message as string}</p>}

            <label style={labelStyle}>Password <span style={{ color: meta.accent }}>*</span></label>
            <div style={{ position: 'relative' }}>
              <input {...register('password')} type={showPw ? 'text' : 'password'} placeholder="••••••••" style={{ ...inputStyle, borderColor: errors.password ? '#ef4444' : 'rgba(255,255,255,0.12)' }} autoComplete="new-password" />
              <button type="button" onClick={() => setShowPw(v => !v)} tabIndex={-1} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'rgba(255,255,255,0.45)', cursor: 'pointer', fontSize: '1rem', padding: 0 }}>{showPw ? '🙈' : '👁'}</button>
            </div>
            {errors.password && <p style={errorStyle}>{errors.password.message as string}</p>}

            <label style={labelStyle}>Confirm Password <span style={{ color: meta.accent }}>*</span></label>
            <div style={{ position: 'relative' }}>
              <input {...register('confirm_password')} type={showCPw ? 'text' : 'password'} placeholder="••••••••" style={{ ...inputStyle, borderColor: errors.confirm_password ? '#ef4444' : 'rgba(255,255,255,0.12)' }} autoComplete="new-password" />
              <button type="button" onClick={() => setShowCPw(v => !v)} tabIndex={-1} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'rgba(255,255,255,0.45)', cursor: 'pointer', fontSize: '1rem', padding: 0 }}>{showCPw ? '🙈' : '👁'}</button>
            </div>
            {errors.confirm_password && <p style={errorStyle}>{errors.confirm_password.message as string}</p>}

            {/* ── Referral code ─────────────────────────────────────────────── */}
            <div style={{ marginTop: '1.1rem', paddingTop: '1rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
              <label style={labelStyle}>
                Referral Code{' '}
                <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.35)', textTransform: 'none', letterSpacing: 0 }}>(optional)</span>
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  value={referralCode}
                  onChange={handleReferralChange}
                  placeholder="e.g. EARNJEAN4A2B"
                  maxLength={24}
                  autoComplete="off"
                  spellCheck={false}
                  style={{
                    ...inputStyle,
                    borderColor: refStatus === 'valid'
                      ? '#22c55e'
                      : refStatus === 'invalid'
                        ? '#ef4444'
                        : 'rgba(255,255,255,0.12)',
                    paddingRight: 36,
                    fontFamily: 'monospace',
                    letterSpacing: '0.05em',
                  }}
                />
                {refStatus === 'checking' && (
                  <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', color: 'rgba(255,255,255,0.4)' }}>
                    …
                  </span>
                )}
                {refStatus === 'valid' && (
                  <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: '1rem' }}>✅</span>
                )}
                {refStatus === 'invalid' && (
                  <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', fontSize: '1rem' }}>❌</span>
                )}
              </div>
              {refStatus === 'valid' && (
                <p style={{ fontSize: '0.78rem', color: '#4ade80', marginTop: '0.3rem' }}>
                  Referred by <strong>{refCreatorName}</strong> — you both earn rewards on your first booking!
                </p>
              )}
              {refStatus === 'invalid' && (
                <p style={{ fontSize: '0.78rem', color: '#f87171', marginTop: '0.3rem' }}>
                  Code not found. Leave blank to continue without a referral.
                </p>
              )}
            </div>

            {/* ── Role-specific fields ─────────────────────────────────────── */}
            {extraFields.length > 0 && (
              <div style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                {extraFields.map(field => (
                  <SignupFormField
                    key={field.name}
                    field={field}
                    register={register}
                    error={(errors as any)[field.name]}
                    accent={meta.accent}
                  />
                ))}
              </div>
            )}

            {/* ── Terms checkbox ───────────────────────────────────────────── */}
            <div style={{ marginTop: '1.25rem', display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
              <input
                {...register('terms')}
                type="checkbox"
                id="terms"
                style={{ marginTop: 3, accentColor: meta.accent, width: 16, height: 16, flexShrink: 0, cursor: 'pointer' }}
              />
              <label htmlFor="terms" style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.55)', cursor: 'pointer', lineHeight: 1.5 }}>
                I agree to the{' '}
                <Link href="/terms" style={{ color: meta.accent, textDecoration: 'none' }}>Terms of Service</Link>
                {' '}and{' '}
                <Link href="/privacy" style={{ color: meta.accent, textDecoration: 'none' }}>Privacy Policy</Link>
              </label>
            </div>
            {errors.terms && <p style={errorStyle}>{errors.terms.message as string}</p>}

            {/* ── Submit ───────────────────────────────────────────────────── */}
            <button
              type="submit"
              disabled={submitting}
              style={{
                width: '100%',
                marginTop: '1.5rem',
                height: 44,
                background: submitting ? 'rgba(255,255,255,0.15)' : meta.accent,
                color: '#000',
                border: 'none',
                borderRadius: 50,
                fontSize: '0.95rem',
                fontWeight: 600,
                cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                transition: 'opacity 0.15s',
                fontFamily: 'inherit',
              }}
            >
              {submitting ? (
                <>
                  <span style={{ display: 'inline-block', width: 16, height: 16, border: '2px solid rgba(0,0,0,0.3)', borderTopColor: '#000', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
                  Creating account…
                </>
              ) : `Create ${meta.label} Account`}
            </button>
          </form>

          <p className="auth-switch" style={{ marginTop: '1.25rem' }}>
            Already have an account?{' '}
            <Link href={`/${role}/login`} style={{ color: meta.accent, textDecoration: 'none', fontWeight: 600 }}>
              Log in to your {meta.label} portal
            </Link>
          </p>
        </div>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        select option { background: #1a1a2e; color: #fff; }
      `}</style>
    </div>
  );
}
