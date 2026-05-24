'use client';

import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface ResetResult {
  email: string;
  status: 'sent' | 'failed';
  error?: string;
}

export default function SendPasswordResetsPage() {
  const [loading, setLoading]   = useState(false);
  const [results, setResults]   = useState<ResetResult[]>([]);
  const [summary, setSummary]   = useState<{ sent: number; failed: number } | null>(null);
  const [error, setError]       = useState('');

  async function handleSend() {
    if (!confirm('Send password reset emails to all 20 migrated users? This will send real emails.')) return;
    setError('');
    setResults([]);
    setSummary(null);
    setLoading(true);
    try {
      const res  = await fetch('/api/admin/send-password-resets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Failed to send resets.'); return; }
      setResults(data.results ?? []);
      setSummary({ sent: data.sent, failed: data.failed });
    } catch (err: any) {
      setError('Network error.');
    } finally {
      setLoading(false);
    }
  }

  const MIGRATED_EMAILS = [
    'garden@eatalyft.cm','njeiforbi@eatalyft.cm','nation@eatalyft.cm',
    'vivi@eatalyft.cm','rose@eatalyft.cm','eatalyftcmr@gmail.com',
    'hotel@eatalyft.cm','admin@eatalyft.cm','eatalyft.dev@gmail.com',
    'ndangawilton21@gmail.com','rawlingsmandela1@gmail.com',
    'ndangamarina08@gmail.com','dakid2de@gmail.com','frufarad88@gmail.com',
    'adumohammed2002@gmail.com','shalomndumbi247@gmail.com',
    'ngwaboy88@gmail.com','ndumbipraises25@gmail.com',
    'nkwatewaltersnchinda@gmail.com','superadmin@eatalyft.com',
  ];

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">
      <Card className="border-red-200 dark:border-red-900">
        <CardHeader>
          <CardTitle className="text-xl font-bold flex items-center gap-2">
            📧 Send Password Resets
          </CardTitle>
          <CardDescription>
            All 20 migrated Supabase users have no password set. Click below to email them a
            reset link so they can create their own password and sign in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-amber-50 dark:bg-amber-950 border border-amber-300 dark:border-amber-700 rounded p-3 text-sm text-amber-800 dark:text-amber-300">
            ⚠️ This sends <strong>{MIGRATED_EMAILS.length} emails</strong> via Supabase. Each user will receive a
            link to set their own password. The script applies a 350ms delay between sends to respect rate limits.
          </div>

          <div className="rounded border dark:border-gray-700 divide-y dark:divide-gray-700 text-sm">
            {MIGRATED_EMAILS.map(email => {
              const r = results.find(x => x.email === email);
              return (
                <div key={email} className="flex items-center justify-between px-3 py-2">
                  <span className="font-mono text-xs">{email}</span>
                  {r ? (
                    <Badge variant={r.status === 'sent' ? 'default' : 'destructive'} className="text-xs">
                      {r.status === 'sent' ? '✓ Sent' : `✗ ${r.error ?? 'Failed'}`}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs text-gray-400">Pending</Badge>
                  )}
                </div>
              );
            })}
          </div>

          {error && (
            <div className="rounded bg-red-50 dark:bg-red-950 border border-red-300 dark:border-red-700 p-3 text-sm text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {summary && (
            <div className="rounded bg-green-50 dark:bg-green-950 border border-green-300 dark:border-green-700 p-3 text-sm text-green-700 dark:text-green-300">
              Done — <strong>{summary.sent} sent</strong>, {summary.failed} failed.
            </div>
          )}

          <Button
            onClick={handleSend}
            disabled={loading}
            className="w-full bg-red-600 hover:bg-red-700 text-white font-semibold"
          >
            {loading ? `Sending resets… (this takes ~${Math.ceil(MIGRATED_EMAILS.length * 0.35)}s)` : `Send Password Resets to All ${MIGRATED_EMAILS.length} Users`}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
