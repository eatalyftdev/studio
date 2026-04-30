/**
 * @fileOverview /unauthorized — shown when an authenticated user tries to
 * access a subdomain panel they don't have the role for.
 *
 * Lives only on the apex domain. Subdomain middleware redirects here.
 */

import Link from 'next/link';
import { ShieldAlert, ArrowLeft, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';

export const metadata = {
  title: 'Access Denied — EataLyft',
  robots: { index: false, follow: false },
};

export default function UnauthorizedPage() {
  return (
    <main className="min-h-dvh bg-background text-foreground flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md text-center space-y-6">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-destructive/10 border border-destructive/20 flex items-center justify-center">
          <ShieldAlert className="w-8 h-8 text-destructive" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-black tracking-tight">Access denied</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Your account doesn't have permission to view this panel.
            If you think this is a mistake, sign in again with the right account
            or contact your administrator.
          </p>
        </div>

        <div className="flex flex-col gap-3 pt-4">
          <Button asChild className="w-full h-12 rounded-xl font-bold">
            <Link href="/">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to home
            </Link>
          </Button>

          <Button asChild variant="outline" className="w-full h-12 rounded-xl font-bold">
            <Link href="/login">
              <LogOut className="w-4 h-4 mr-2" />
              Sign in with a different account
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
