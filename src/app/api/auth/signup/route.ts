import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getAdminClient } from '@/lib/supabase/admin';
import { VALID_ROLES, generateReferralCode } from '@/lib/auth/roles';
import type { Role } from '@/lib/auth/roles';

function anonClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { role, full_name, email, phone, password, ...roleFields } = body as {
      role: Role;
      full_name: string;
      email: string;
      phone: string;
      password: string;
      [key: string]: unknown;
    };

    // 1. Validate role
    if (!VALID_ROLES.includes(role)) {
      return NextResponse.json({ error: 'Invalid role.' }, { status: 400 });
    }

    // 2. Admin code gate
    if (role === 'admin') {
      const code = (roleFields.admin_code as string) ?? '';
      if (!process.env.ADMIN_SIGNUP_CODE || code !== process.env.ADMIN_SIGNUP_CODE) {
        return NextResponse.json({ error: 'Invalid admin access code.' }, { status: 403 });
      }
    }

    const admin = getAdminClient();
    if (!admin) {
      return NextResponse.json({ error: 'Server configuration error.' }, { status: 500 });
    }

    // 3. Create Supabase Auth user
    const supabase = anonClient();
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name, phone, role },
      },
    });

    if (authError) {
      const msg = authError.message.toLowerCase().includes('already registered')
        ? 'An account with this email already exists. Please log in.'
        : authError.message;
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const userId = authData.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Signup failed. Please try again.' }, { status: 500 });
    }

    // Normalised E.164 phone
    const normPhone = phone.startsWith('+') ? phone : `+237${phone.replace(/\D/g, '')}`;

    // Status: users and creators get immediate access
    const immediateRoles: Role[] = ['user', 'creator'];
    const status = immediateRoles.includes(role) ? 'active' : 'pending';

    // 4. Upsert profiles row
    await admin.from('profiles').upsert({
      id:           userId,
      display_name: full_name,
      phone:        normPhone,
      email,
      role,
      status,
      created_at:   new Date().toISOString(),
    });

    // 5. Role extension table
    try {
      switch (role) {
        case 'vendor':
          await admin.from('vendors').insert({
            id:          userId,
            name:        roleFields.business_name,
            type:        roleFields.business_type,
            address:     roleFields.address,
            city:        roleFields.city,
            description: roleFields.description ?? '',
            is_open:     false,
            rating:      0,
          });
          break;

        case 'driver':
          await admin.from('driver_profiles').insert({
            id:            userId,
            vehicle_type:  roleFields.vehicle_type,
            vehicle_plate: roleFields.vehicle_plate,
            vehicle_make:  roleFields.vehicle_make ?? '',
            id_number:     roleFields.id_number,
            city:          roleFields.city,
            is_available:  false,
            is_verified:   false,
            rating:        0,
            total_rides:   0,
          });
          break;

        case 'agent':
          await admin.from('agent_profiles').insert({
            id:           userId,
            station:      roleFields.station,
            city:         roleFields.city,
            id_number:    roleFields.id_number,
            is_available: false,
            rating:       0,
          });
          break;

        case 'creator': {
          const refCode = (roleFields.referral_code as string)?.trim() ||
            generateReferralCode(full_name);
          await admin.from('influencer_profiles').insert({
            id:              userId,
            referral_code:   refCode,
            platform:        roleFields.platform,
            audience_size:   roleFields.audience_size ?? '',
            tier:            'bronze',
            total_referrals: 0,
          });
          break;
        }

        case 'handyman':
          await admin.from('handyman_profiles').insert({
            id:             userId,
            services:       [roleFields.services],
            experience_yrs: Number(roleFields.experience_yrs) || 0,
            rate_per_hour:  Number(roleFields.rate_per_hour) || 0,
            city:           roleFields.city,
            is_available:   false,
            rating:         0,
          });
          break;

        case 'dispatch':
          await admin.from('dispatcher_profiles').insert({
            id:          userId,
            employee_id: roleFields.employee_id ?? '',
            department:  roleFields.department,
          });
          break;

        case 'ledger':
          await admin.from('accountant_profiles').insert({
            id:          userId,
            employee_id: roleFields.employee_id ?? '',
            department:  roleFields.department,
          });
          break;

        case 'admin':
          await admin.from('admin_profiles').insert({
            id:          userId,
            department:  roleFields.department,
            permissions: [],
            is_super:    false,
          });
          break;

        default:
          break;
      }
    } catch (dbErr) {
      console.error('[signup] role extension table error:', dbErr);
      // Account was created — return partial success
      return NextResponse.json({
        success: true,
        partial: true,
        role,
        redirectTo: `/${role}/dashboard`,
        warning: 'Account created but profile setup failed. Contact support.',
      });
    }

    // 6. Create wallet
    try {
      await admin.from('wallets').insert({
        user_id:  userId,
        balance:  0,
        points:   0,
        currency: 'XAF',
      });
    } catch (_) {
      // Non-fatal
    }

    // 7. Determine redirect
    const redirectMap: Record<Role, string> = {
      user:     '/user/dashboard',
      vendor:   '/vendor/onboarding',
      driver:   '/driver/onboarding',
      agent:    '/agent/onboarding',
      creator:  '/creator/dashboard',
      handyman: '/handyman/onboarding',
      dispatch: '/dispatch/dashboard',
      ledger:   '/ledger/dashboard',
      admin:    '/admin/dashboard',
    };

    return NextResponse.json({
      success: true,
      role,
      redirectTo: redirectMap[role],
    });

  } catch (err) {
    console.error('[signup] unexpected error:', err);
    return NextResponse.json({ error: 'Unexpected server error.' }, { status: 500 });
  }
}
