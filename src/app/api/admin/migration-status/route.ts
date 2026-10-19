import { NextResponse } from 'next/server';
import { getDbPool } from '@/lib/supabase-server';
import { withAdminAuth } from '@/lib/api-auth';

const TABLES = [
  { name: 'profiles',          label: 'User Profiles',      category: 'core',      firebaseCollection: 'users' },
  { name: 'wallets',           label: 'Wallets',            category: 'core',      firebaseCollection: 'wallets' },
  { name: 'wallet_transactions',label: 'Wallet Transactions',category: 'core',     firebaseCollection: null },
  { name: 'app_settings',      label: 'App Settings',       category: 'config',    firebaseCollection: 'system/settings' },
  { name: 'role_permissions',  label: 'Role Permissions',   category: 'config',    firebaseCollection: null },
  { name: 'auth_sessions',     label: 'Auth Sessions',      category: 'config',    firebaseCollection: null },
  { name: 'driver_profiles',   label: 'Driver Profiles',    category: 'partners',  firebaseCollection: 'drivers' },
  { name: 'agent_profiles',    label: 'Agent Profiles',     category: 'partners',  firebaseCollection: 'agents' },
  { name: 'handyman_profiles', label: 'Handyman Profiles',  category: 'partners',  firebaseCollection: 'handymen' },
  { name: 'nanny_profiles',    label: 'Nanny/Cleaner Profiles', category: 'partners', firebaseCollection: 'nannies' },
  { name: 'hotel_profiles',    label: 'Hotel Profiles',     category: 'partners',  firebaseCollection: 'hotels' },
  { name: 'vendor_profiles',   label: 'Vendor Profiles',    category: 'partners',  firebaseCollection: 'vendors' },
  { name: 'audit_logs',        label: 'Audit Logs',         category: 'system',    firebaseCollection: 'audit_logs' },
];

async function getMigrationStatus() {
  // Operational tool — never available in production (interim guard; see
  // docs/SECURITY-ADMIN-SURFACES-DESIGN.md).
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  const pool = getDbPool();
  if (!pool) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  }

  try {
    const counts: Record<string, number> = {};
    await Promise.all(
      TABLES.map(async (t) => {
        try {
          const res = await pool.query(`SELECT COUNT(*)::int AS n FROM public."${t.name}"`);
          counts[t.name] = res.rows[0].n;
        } catch {
          counts[t.name] = -1;
        }
      })
    );

    const tables = TABLES.map(t => ({
      ...t,
      count:  counts[t.name] ?? -1,
      status: counts[t.name] === -1 ? 'error'
             : counts[t.name] === 0  ? 'empty'
             : 'populated',
    }));

    const totalRows    = tables.filter(t => t.count >= 0).reduce((s, t) => s + t.count, 0);
    const populated    = tables.filter(t => t.status === 'populated').length;
    const empty        = tables.filter(t => t.status === 'empty').length;
    const errors       = tables.filter(t => t.status === 'error').length;

    return NextResponse.json({
      tables,
      summary: { totalRows, populated, empty, errors, total: TABLES.length },
      checkedAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export const GET = withAdminAuth(getMigrationStatus);
