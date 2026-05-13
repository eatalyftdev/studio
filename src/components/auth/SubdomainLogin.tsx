'use client';

import React, { useState } from 'react';
import { useRole } from '@/lib/subdomainContext';
import { ROLE_REGISTRY } from '@/config/roles';
import { useAuth, useUser } from '@/firebase';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { useRouter, useSearchParams } from 'next/navigation';
import '@/styles/auth.css';

export function SubdomainLogin() {
  const role = useRole();
  const auth = useAuth();
  const { user } = useUser();
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword]     = useState('');
  const [error, setError]           = useState('');
  const [loading, setLoading]       = useState(false);

  // If user is already logged in, we could redirect them
  // but AppInitializer usually handles this.

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!auth) return;
    
    setLoading(true);
    setError('');
    
    try {
      // 1. Firebase Sign In
      const userCredential = await signInWithEmailAndPassword(auth, identifier, password);
      const idToken = await userCredential.user.getIdToken();

      // 2. Mint session cookie via our role-aware API
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken })
      });

      const data = await res.json();
      
      if (!res.ok) {
        // If wrong portal, we show the message from the API
        setError(data.detail || data.error || 'Login failed');
        // Sign out from Firebase if portal mismatch to keep state consistent
        await signOut(auth);
        return;
      }

      // 3. Success! Redirect to the provided 'next' path or the role's dashboard
      const redirectUrl = next ? decodeURIComponent(next) : data.redirect;
      window.location.href = redirectUrl;

    } catch (err: any) {
      console.error('Login error:', err);
      setError(err.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-screen">
      {/* Left panel — role branding */}
      <div className="auth-left">
        <div className="role-icon">{role.logo_icon}</div>
        <h1 className="role-title">EataLyft<br/><span>{role.label}</span></h1>
        <p className="role-tagline">{getRoleTagline(role.key)}</p>
        <ul className="role-features">
          {getRoleFeatures(role.key).map(f => <li key={f}>{f}</li>)}
        </ul>
      </div>

      {/* Right panel — login form */}
      <div className="auth-right">
        <div className="auth-card">
          <h2>Sign in to {role.label} Portal</h2>
          <p className="auth-sub">Enter your email and password</p>

          <form onSubmit={handleSubmit}>
            <label>Email Address</label>
            <input
              type="email"
              placeholder="name@example.com"
              value={identifier}
              onChange={e => setIdentifier(e.target.value)}
              className={error ? 'input-error' : ''}
              required
              autoComplete="username"
            />

            <label>Password</label>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={e => setPassword(e.target.value)}
              className={error ? 'input-error' : ''}
              required
              autoComplete="current-password"
            />

            {error && <div className="auth-error">{error}</div>}

            <button
              type="submit"
              className="auth-btn"
              disabled={loading}
            >
              {loading ? 'Signing in...' : `Sign in`}
            </button>
          </form>

          {role.signup_enabled && (
            <p className="auth-switch">
              Don't have an account?{' '}
              <a href={role.login_path.replace('/login', '/signup')}>
                Create one →
              </a>
            </p>
          )}

          <a className="auth-forgot" href="/forgot-password">
            Forgot password?
          </a>

          {/* Wrong portal? Help text */}
          <div className="auth-wrong-portal">
            <details>
              <summary>Not a {role.label}? Find your portal →</summary>
              <div className="portal-links">
                {Object.entries(ROLE_REGISTRY).map(([key, r]) => (
                  <a key={key} href={buildRoleUrl(r)}>
                    {r.logo_icon} {r.label}
                  </a>
                ))}
              </div>
            </details>
          </div>
        </div>
      </div>
    </div>
  );
}

function getRoleTagline(key: string): string {
  const taglines: Record<string, string> = {
    admin:    'Full system control at your command.',
    vendor:   'Manage your menu, orders, and revenue.',
    dispatch: 'Accept deliveries and track your earnings.',
    agency:   'Manage your team, clients, and bookings.',
    ledger:   'Full financial visibility and reporting.',
    user:     'Order food, services, and more.',
    creator:  'Create content and grow your audience.',
    handyman: 'Find jobs, manage bookings, get paid.',
    nanny:    'Manage your schedule and client bookings.',
    cleaner:  'Find cleaning jobs near you.',
    hotel:    'Manage rooms, bookings, and guests.',
  };
  return taglines[key] ?? '';
}

function getRoleFeatures(key: string): string[] {
  const features: Record<string, string[]> = {
    admin:    ['System Analytics', 'User Management', 'Revenue Control'],
    vendor:   ['Menu Editor', 'Order Management', 'Earnings Dashboard'],
    dispatch: ['Real-time Tracking', 'Instant Payouts', 'Flexible Hours'],
    agency:   ['Staff Scheduling', 'Client Portal', 'Automated Invoicing'],
    ledger:   ['Tax Reporting', 'Payroll Processing', 'Audit Logs'],
    user:     ['Fast Delivery', 'Trusted Partners', 'Secure Payments'],
  };
  return features[key] ?? ['Dashboard Access', 'Profile Settings', 'Support 24/7'];
}

function buildRoleUrl(role: any): string {
  const apex = process.env.NEXT_PUBLIC_APEX_DOMAIN || 'eatalyft.cm';
  if (role.subdomain) {
    return `https://${role.subdomain}.${apex}${role.login_path}`;
  }
  return `https://${apex}${role.login_path}`;
}
