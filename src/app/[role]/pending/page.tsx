import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Clock3 } from 'lucide-react';
import { getServerUser } from '@/lib/auth/getServerUser';
import { canonicalRole } from '@/lib/auth/role-canonical';
import { ROLE_CONFIG, type EatalyftRole } from '@/lib/auth/role-config';
import { getDashboardForRole, getLoginForRole } from '@/lib/route-policy';

export const dynamic = 'force-dynamic';

function roleEntry(role: string) {
  const canonical = canonicalRole(role);
  return ROLE_CONFIG[canonical as EatalyftRole] ?? ROLE_CONFIG[role as EatalyftRole] ?? null;
}

export default async function RolePendingPage({
  params,
}: {
  params: Promise<{ role: string }>;
}) {
  const { role } = await params;
  const entry = roleEntry(role);
  if (!entry) notFound();

  const user = await getServerUser();
  if (!user) redirect(entry.loginPath);

  const pathRole = canonicalRole(role);
  if (canonicalRole(user.role) !== pathRole) {
    redirect(getDashboardForRole(user.role));
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-12">
      <section className="w-full max-w-lg rounded-3xl border border-border bg-card p-8 text-center shadow-xl">
        <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600">
          <Clock3 className="size-8" aria-hidden="true" />
        </div>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-muted-foreground">
          Application received
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight">
          {entry.label} review in progress
        </h1>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">
          We are reviewing the account for {user.email ?? 'your email'}. You will be redirected to
          your dashboard as soon as it is approved.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href={`/${role}/pending`}
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border px-6 text-sm font-bold"
          >
            Check status
          </Link>
          <Link
            href="/contact"
            className="inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-6 text-sm font-bold text-primary-foreground"
          >
            Contact support
          </Link>
        </div>
        <p className="mt-6 text-xs text-muted-foreground">
          Need a status update? Email{' '}
          <a className="font-semibold text-foreground underline" href="mailto:support@eatalyft.com">
            support@eatalyft.com
          </a>
          .
        </p>
      </section>
    </main>
  );
}
