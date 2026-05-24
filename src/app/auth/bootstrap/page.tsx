'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * /admin/magic-link — Bootstrap sign-in for superadmin.
 * Public page (no session required). Uses WEBSOCKET_SECRET to authorize magic link generation.
 * After the superadmin signs in, this page is no longer needed.
 */
export default function MagicLinkPage() {
  const [secret, setSecret]   = useState('');
  const [email, setEmail]     = useState('superadmin@eatalyft.com');
  const [link, setLink]       = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLink('');
    setLoading(true);
    try {
      const res  = await fetch('/api/admin/magic-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret, email }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Failed to generate link.'); return; }
      setLink(data.link);
    } catch (err: any) {
      setError('Network error. Is the server running?');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-950 p-4">
      <Card className="w-full max-w-lg border-red-800 bg-gray-900 text-white shadow-2xl">
        <CardHeader className="text-center border-b border-gray-700 pb-4">
          <div className="mx-auto mb-2 text-4xl">🔐</div>
          <CardTitle className="text-2xl font-bold text-red-500">Superadmin Bootstrap</CardTitle>
          <CardDescription className="text-gray-400">
            Generate a one-time sign-in link for a superadmin account.<br />
            Requires your <span className="font-mono text-yellow-400">WEBSOCKET_SECRET</span> from Replit Secrets.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          <form onSubmit={handleGenerate} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Admin Email
              </label>
              <Input
                type="email"
                required
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="superadmin@eatalyft.com"
                className="bg-gray-800 border-gray-600 text-white placeholder:text-gray-500"
                disabled={loading}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-300 mb-1">
                Bootstrap Secret <span className="text-yellow-400 text-xs">(WEBSOCKET_SECRET)</span>
              </label>
              <Input
                type="password"
                required
                value={secret}
                onChange={e => setSecret(e.target.value)}
                placeholder="Paste your WEBSOCKET_SECRET here"
                className="bg-gray-800 border-gray-600 text-white placeholder:text-gray-500"
                disabled={loading}
              />
            </div>

            {error && (
              <div className="rounded bg-red-900/50 border border-red-700 p-3 text-sm text-red-300">
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading || !secret || !email}
              className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold"
            >
              {loading ? 'Generating...' : 'Generate Sign-In Link'}
            </Button>
          </form>

          {link && (
            <div className="mt-6 space-y-3">
              <div className="rounded bg-green-900/40 border border-green-700 p-3">
                <p className="text-green-400 text-sm font-semibold mb-2">✅ Magic link generated! Click below to sign in:</p>
                <a
                  href={link}
                  className="block w-full text-center bg-green-700 hover:bg-green-600 text-white font-bold py-2 px-4 rounded transition"
                >
                  Sign In as Superadmin →
                </a>
              </div>
              <p className="text-xs text-gray-500 text-center">
                This link is single-use and expires in 1 hour. Do not share it.
              </p>
            </div>
          )}

          <div className="mt-6 border-t border-gray-700 pt-4 text-xs text-gray-500 space-y-1">
            <p>• The link signs you straight into <code>/admin/dashboard</code></p>
            <p>• After signing in, go to <strong className="text-gray-400">Admin → Send Password Resets</strong> to unlock all other accounts</p>
            <p>• This page is only accessible during initial setup</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
