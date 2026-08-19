'use client';

/**
 * Customer (user role) Phone OTP sign-up form.
 *
 * Flow:
 *   Step 1 — Enter name, phone, email, password + accept terms
 *   Step 2 — Firebase phone OTP verification (6-digit boxes)
 *   Step 3 — Account creation spinner → redirect to dashboard
 *
 * After OTP confirmation the Firebase ID token is:
 *   a. Sent to /api/auth/signup (with firebase_id_token so it skips re-creating the user)
 *   b. Exchanged for a session cookie via /api/auth/session
 */

import React, { useState, useRef, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  type ConfirmationResult,
} from 'firebase/auth';
import { firebaseAuth } from '@/lib/firebase/client';
import '@/styles/auth.css';
import { PasswordRequirementsAlert } from '@/components/shadcn-space/alert/alert-01';

type Step = 'details' | 'otp' | 'creating';

const ACCENT = '#F97316';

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

function normalisePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+')) return `+${digits}`;
  if (digits.startsWith('237')) return `+${digits}`;
  return `+237${digits}`;
}

function Spinner({ color = '#000' }: { color?: string }) {
  return (
    <span style={{
      display: 'inline-block', width: 16, height: 16,
      border: `2px solid rgba(${color === '#000' ? '0,0,0' : '255,255,255'},0.3)`,
      borderTopColor: color, borderRadius: '50%',
      animation: 'spin 0.7s linear infinite',
    }} />
  );
}

export default function UserOtpSignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [step, setStep]               = useState<Step>('details');
  const [error, setError]             = useState('');
  const [isBusy, setIsBusy]           = useState(false);

  // Step 1 fields
  const [fullName, setFullName]       = useState('');
  const [phone, setPhone]             = useState('');
  const [email, setEmail]             = useState('');
  const [password, setPassword]       = useState('');
  const [showPw, setShowPw]           = useState(false);
  const [terms, setTerms]             = useState(false);
  const [referral, setReferral]       = useState(
    (searchParams.get('ref') ?? '').toUpperCase()
  );

  // Step 2 — OTP
  const [otp, setOtp]                         = useState(['', '', '', '', '', '']);
  const otpRefs                               = [
    useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null),
  ];
  const [confirmation, setConfirmation]       = useState<ConfirmationResult | null>(null);
  const [cooldown, setCooldown]               = useState(0);
  const recaptchaContainerRef                 = useRef<HTMLDivElement>(null);
  const recaptchaVerifierRef                  = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown(s => s - 1), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  // ── Validation ────────────────────────────────────────────────────────────
  function validateDetails(): string | null {
    if (fullName.trim().length < 2)            return 'Enter your full name (at least 2 characters).';
    if (!/^\+?[1-9]\d{7,14}$/.test(normalisePhone(phone)))
                                                return 'Enter a valid phone number (e.g. +237 6XX XXX XXX).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
                                                return 'Enter a valid email address.';
    if (password.length < 8)                   return 'Password must be at least 8 characters.';
    if (!terms)                                return 'You must accept the Terms of Service.';
    return null;
  }

  // ── Step 1 → send OTP ─────────────────────────────────────────────────────
  async function sendOtp() {
    setError('');
    const err = validateDetails();
    if (err) { setError(err); return; }

    const normPhone = normalisePhone(phone);
    setIsBusy(true);

    try {
      // Server-side uniqueness check
      const checkRes  = await fetch(`/api/auth/check-phone?phone=${encodeURIComponent(normPhone)}`);
      const checkData = await checkRes.json();
      if (checkData.exists) {
        setError('This phone number is already registered. Please log in instead.');
        return;
      }

      // Initialise invisible reCAPTCHA
      if (!recaptchaVerifierRef.current) {
        recaptchaVerifierRef.current = new RecaptchaVerifier(
          firebaseAuth,
          recaptchaContainerRef.current!,
          { size: 'invisible' },
        );
      }

      const result = await signInWithPhoneNumber(
        firebaseAuth,
        normPhone,
        recaptchaVerifierRef.current,
      );
      setConfirmation(result);
      setStep('otp');
      setCooldown(60);
    } catch (e: any) {
      console.error('[OTP send]', e);
      recaptchaVerifierRef.current?.clear();
      recaptchaVerifierRef.current = null;
      setError(
        e.code === 'auth/invalid-phone-number' ? 'Invalid phone number. Use +237XXXXXXXXX format.' :
        e.code === 'auth/too-many-requests'    ? 'Too many requests. Please wait and try again.' :
        'Failed to send OTP — please check your number and try again.',
      );
    } finally {
      setIsBusy(false);
    }
  }

  // ── Step 2 → verify OTP → create account ──────────────────────────────────
  async function verifyAndCreate() {
    if (!confirmation) return;
    const code = otp.join('');
    if (code.length < 6) { setError('Enter the full 6-digit code.'); return; }

    setError('');
    setIsBusy(true);
    setStep('creating');

    try {
      // 1. Confirm OTP — Firebase Phone Auth
      const result  = await confirmation.confirm(code);
      const idToken = await result.user.getIdToken();

      // 2. Create the account (signup API uses firebase_id_token to skip re-creating the Auth user)
      const signupRes = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role:               'user',
          full_name:          fullName.trim(),
          email,
          phone:              normalisePhone(phone),
          password,
          firebase_id_token:  idToken,
          ...(referral ? { referred_by_code: referral } : {}),
        }),
      });
      const signupData = await signupRes.json();
      if (!signupRes.ok || signupData.error) throw new Error(signupData.error ?? 'Account creation failed');

      // 3. Exchange ID token for session cookie
      const sessionRes = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      if (!sessionRes.ok) {
        const sessionBody = await sessionRes.json().catch(() => ({}));
        throw new Error(
          sessionBody.detail ||
          sessionBody.message ||
          'Account created but sign-in failed — please go to the login page and sign in.',
        );
      }

      router.push(signupData.redirectTo ?? '/user/dashboard');
    } catch (e: any) {
      console.error('[OTP verify]', e);
      setError(
        e.code === 'auth/invalid-verification-code' ? 'Incorrect code — check and try again.' :
        e.code === 'auth/code-expired'              ? 'Code expired. Request a new one.' :
        e.message ?? 'Verification failed. Please try again.',
      );
      setStep('otp');
    } finally {
      setIsBusy(false);
    }
  }

  // ── Resend ────────────────────────────────────────────────────────────────
  async function resendOtp() {
    if (cooldown > 0) return;
    recaptchaVerifierRef.current?.clear();
    recaptchaVerifierRef.current = null;
    setConfirmation(null);
    setOtp(['', '', '', '', '', '']);
    setError('');
    setStep('details');
    await sendOtp();
  }

  // ── OTP input helpers ─────────────────────────────────────────────────────
  function handleOtpInput(i: number, val: string) {
    if (!/^\d*$/.test(val)) return;
    const next = [...otp]; next[i] = val.slice(-1); setOtp(next);
    if (val && i < 5) otpRefs[i + 1].current?.focus();
  }
  function handleOtpKey(i: number, e: React.KeyboardEvent) {
    if (e.key === 'Backspace' && !otp[i] && i > 0) otpRefs[i - 1].current?.focus();
  }
  function handleOtpPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const text = (e as any).clipboardData?.getData('text')?.replace(/\D/g, '').slice(0, 6) ?? '';
    if (text.length === 6) { setOtp(text.split('')); otpRefs[5].current?.focus(); }
  }

  const otpFilled = otp.join('').length === 6;

  return (
    <div className="auth-screen" style={{ '--color-bg': '#0f0f0f', '--color-accent': ACCENT } as React.CSSProperties}>
      {/* Invisible reCAPTCHA mount point */}
      <div ref={recaptchaContainerRef} id="recaptcha-container" style={{ position: 'absolute', bottom: 0 }} />

      {/* ── Left branding ── */}
      <div className="auth-left">
        <div className="role-icon">🛵</div>
        <h1 className="role-title">EataLyft<br /><span>Customer</span></h1>
        <p className="role-tagline">Order food, book rides, send parcels — all in one app.</p>
        <ul className="role-features">
          <li>🍔 Food delivery from local restaurants</li>
          <li>🚗 Safe, affordable rides across the city</li>
          <li>📦 Fast parcel delivery at your door</li>
          <li>🚌 Bus tickets with live seat selection</li>
        </ul>
      </div>

      {/* ── Right form panel ── */}
      <div className="auth-right">
        <div className="auth-card">

          {/* Step progress bar */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 24 }}>
            {(['details', 'otp', 'creating'] as Step[]).map((s, i) => {
              const stepIndex = ['details', 'otp', 'creating'].indexOf(step);
              const active    = i <= stepIndex;
              return (
                <div key={s} style={{
                  height: 3, flex: 1, borderRadius: 4,
                  background: active ? ACCENT : 'rgba(255,255,255,0.1)',
                  transition: 'background 0.3s',
                }} />
              );
            })}
          </div>

          {error && (
            <div className="auth-error" style={{ marginTop: 0, marginBottom: '0.75rem' }}>
              {error}
            </div>
          )}

          {/* ══════════════════ STEP 1 — DETAILS ══════════════════ */}
          {step === 'details' && (
            <>
              <h2 style={{ marginBottom: 4 }}>Create your account</h2>
              <p className="auth-sub">
                Already have one?{' '}
                <Link href="/user/login" style={{ color: ACCENT, textDecoration: 'none', fontWeight: 600 }}>
                  Log in →
                </Link>
              </p>

              <label style={labelStyle}>Full Name <span style={{ color: ACCENT }}>*</span></label>
              <input type="text" value={fullName} onChange={e => setFullName(e.target.value)}
                placeholder="Jean-Paul Mbe" style={inputStyle} autoComplete="name" />

              <label style={labelStyle}>Phone Number <span style={{ color: ACCENT }}>*</span></label>
              <input type="tel" value={phone} onChange={e => setPhone(e.target.value)}
                placeholder="+237 6XX XXX XXX" style={inputStyle} autoComplete="tel" />
              <p style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.3)', marginTop: 4 }}>
                A 6-digit OTP will be sent to this number via SMS.
              </p>

              <label style={labelStyle}>Email Address <span style={{ color: ACCENT }}>*</span></label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)}
                placeholder="name@example.com" style={inputStyle} autoComplete="email" />

              <label style={labelStyle}>Password <span style={{ color: ACCENT }}>*</span></label>
              <div style={{ position: 'relative' }}>
                <input type={showPw ? 'text' : 'password'} value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Min 8 characters" style={inputStyle} autoComplete="new-password" />
                <button type="button" onClick={() => setShowPw(v => !v)} tabIndex={-1}
                  style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'rgba(255,255,255,0.45)', cursor: 'pointer', fontSize: '1rem' }}>
                  {showPw ? '🙈' : '👁'}
                </button>
              </div>

              {password && (
                <PasswordRequirementsAlert
                  password={password}
                  className="border-white/10 bg-white/5 text-white"
                />
              )}

              <label style={{ ...labelStyle, marginTop: '1.3rem' }}>
                Referral Code{' '}
                <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.28)', textTransform: 'none', letterSpacing: 0 }}>(optional)</span>
              </label>
              <input type="text" value={referral} onChange={e => setReferral(e.target.value.toUpperCase())}
                placeholder="e.g. EARNJEAN4A2B" maxLength={24} spellCheck={false}
                style={{ ...inputStyle, fontFamily: 'monospace', letterSpacing: '0.05em' }} />

              <div style={{ marginTop: '1.25rem', display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
                <input type="checkbox" id="terms" checked={terms} onChange={e => setTerms(e.target.checked)}
                  style={{ marginTop: 3, accentColor: ACCENT, width: 16, height: 16, flexShrink: 0, cursor: 'pointer' }} />
                <label htmlFor="terms" style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', lineHeight: 1.5 }}>
                  I agree to the{' '}
                  <Link href="/terms" style={{ color: ACCENT, textDecoration: 'none' }}>Terms of Service</Link>
                  {' '}and{' '}
                  <Link href="/privacy" style={{ color: ACCENT, textDecoration: 'none' }}>Privacy Policy</Link>
                </label>
              </div>

              <button type="button" onClick={sendOtp} disabled={isBusy}
                style={{
                  width: '100%', marginTop: '1.5rem', height: 44,
                  background: isBusy ? 'rgba(255,255,255,0.12)' : ACCENT,
                  color: '#000', border: 'none', borderRadius: 50,
                  fontSize: '0.95rem', fontWeight: 600,
                  cursor: isBusy ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  fontFamily: 'inherit', transition: 'opacity 0.15s',
                }}>
                {isBusy ? <><Spinner /> Sending code…</> : 'Send Verification Code →'}
              </button>
            </>
          )}

          {/* ══════════════════ STEP 2 — OTP ══════════════════ */}
          {step === 'otp' && (
            <>
              <h2 style={{ marginBottom: 4 }}>Verify your number</h2>
              <p className="auth-sub">
                6-digit code sent to{' '}
                <strong style={{ color: '#fff' }}>{normalisePhone(phone)}</strong>
              </p>

              {/* OTP digit boxes */}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', margin: '2rem 0' }}>
                {otp.map((digit, i) => (
                  <input
                    key={i}
                    ref={otpRefs[i]}
                    type="text" inputMode="numeric" maxLength={1} value={digit}
                    onChange={e => handleOtpInput(i, e.target.value)}
                    onKeyDown={e => handleOtpKey(i, e)}
                    onPaste={i === 0 ? (e) => handleOtpPaste(e as any) : undefined}
                    style={{
                      width: 44, height: 54, textAlign: 'center',
                      fontSize: '1.4rem', fontWeight: 700,
                      background: digit ? `rgba(249,115,22,0.12)` : 'rgba(255,255,255,0.04)',
                      border: `2px solid ${digit ? ACCENT : 'rgba(255,255,255,0.12)'}`,
                      borderRadius: 10, color: '#fff', outline: 'none',
                      fontFamily: 'monospace', transition: 'border-color 0.15s',
                    }}
                  />
                ))}
              </div>

              <button type="button" onClick={verifyAndCreate} disabled={isBusy || !otpFilled}
                style={{
                  width: '100%', height: 44,
                  background: otpFilled && !isBusy ? ACCENT : 'rgba(255,255,255,0.08)',
                  color: otpFilled && !isBusy ? '#000' : 'rgba(255,255,255,0.3)',
                  border: 'none', borderRadius: 50, fontSize: '0.95rem', fontWeight: 600,
                  cursor: otpFilled && !isBusy ? 'pointer' : 'not-allowed',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  fontFamily: 'inherit', transition: 'all 0.2s',
                }}>
                {isBusy ? <><Spinner /> Verifying…</> : 'Verify & Create Account ✓'}
              </button>

              <div style={{ textAlign: 'center', marginTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {cooldown > 0 ? (
                  <p style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.3)', margin: 0 }}>
                    Resend available in {cooldown}s
                  </p>
                ) : (
                  <button type="button" onClick={resendOtp}
                    style={{ background: 'none', border: 'none', color: ACCENT, cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, fontFamily: 'inherit' }}>
                    Resend code
                  </button>
                )}
                <button type="button" onClick={() => { setStep('details'); setOtp(['','','','','','']); setError(''); }}
                  style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.35)', cursor: 'pointer', fontSize: '0.8rem', fontFamily: 'inherit' }}>
                  ← Change phone number
                </button>
              </div>
            </>
          )}

          {/* ══════════════════ STEP 3 — CREATING ══════════════════ */}
          {step === 'creating' && (
            <div style={{ textAlign: 'center', padding: '3.5rem 0' }}>
              <div style={{
                width: 56, height: 56,
                border: `3px solid ${ACCENT}`, borderTopColor: 'transparent',
                borderRadius: '50%', animation: 'spin 0.8s linear infinite',
                margin: '0 auto 1.5rem',
              }} />
              <h2 style={{ marginBottom: 8 }}>Setting up your account…</h2>
              <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '0.88rem' }}>This takes just a moment</p>
            </div>
          )}

          {step !== 'creating' && (
            <p className="auth-switch" style={{ marginTop: '1.25rem' }}>
              Already have an account?{' '}
              <Link href="/user/login" style={{ color: ACCENT, textDecoration: 'none', fontWeight: 600 }}>
                Log in
              </Link>
            </p>
          )}
        </div>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
