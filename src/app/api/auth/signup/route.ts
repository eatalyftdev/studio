import { NextRequest, NextResponse } from 'next/server';
import { getAdminClient } from '@/lib/supabase/admin';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { adminAuth } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { VALID_ROLES, generateReferralCode } from '@/lib/auth/roles';
import type { Role } from '@/lib/auth/roles';

/** Resolve a referral code to the creator who owns it.
 *  Checks Firestore promo_codes first, then Supabase influencer_profiles. */
async function resolveReferralCode(
  code: string,
): Promise<{ creatorId: string; creatorName: string } | null> {
  if (!code || code.length < 3) return null;
  const upper = code.toUpperCase();
  try {
    const db = getAdminFirestore();
    if (db) {
      const snap = await db.collection('promo_codes').doc(upper).get();
      if (snap.exists) {
        const d = snap.data()!;
        if (d.isActive && d.type === 'creator_referral' && d.creatorId) {
          const cs = await db.collection('influencers').doc(d.creatorId).get();
          const cd = cs.data();
          return { creatorId: d.creatorId, creatorName: cd?.name || cd?.handle || 'creator' };
        }
      }
    }
    const admin = getAdminClient();
    if (admin) {
      const { data } = await admin
        .from('influencer_profiles')
        .select('id')
        .eq('referral_code', upper)
        .single();
      if (data) return { creatorId: data.id, creatorName: 'creator' };
    }
  } catch (_) {}
  return null;
}

/** Record a new referral in Firestore + Supabase and bump total_referrals. */
async function recordReferral(opts: {
  creatorId: string;
  userId: string;
  userName: string;
  userEmail: string;
  code: string;
  admin: ReturnType<typeof getAdminClient>;
}) {
  const { creatorId, userId, userName, userEmail, code, admin } = opts;
  const now = new Date().toISOString();

  // Firestore: creator_referrals/{creatorId}/list/{userId}
  try {
    const db = getAdminFirestore();
    if (db) {
      await db.collection(`creator_referrals/${creatorId}/list`).doc(userId).set({
        name:         userName,
        email:        userEmail,
        signedUpAt:   FieldValue.serverTimestamp(),
        firstBooking: false,
        earnings:     0,
        code,
      });
      await db.collection('influencers').doc(creatorId).set(
        { totalReferrals: FieldValue.increment(1) },
        { merge: true },
      );
    }
  } catch (e) {
    console.error('[signup] referral Firestore write failed:', e);
  }

  // Supabase: creator_referrals row + influencer_profiles total_referrals
  if (admin) {
    try {
      await admin.from('creator_referrals').insert({
        referrer_id: creatorId,
        referred_id: userId,
        code,
        status:      'signed_up',
        created_at:  now,
      });
      // Increment total_referrals directly (read-modify-write fallback)
      const { data: ipRow } = await admin
        .from('influencer_profiles')
        .select('total_referrals')
        .eq('id', creatorId)
        .single();
      if (ipRow) {
        await admin
          .from('influencer_profiles')
          .update({ total_referrals: (ipRow.total_referrals ?? 0) + 1 })
          .eq('id', creatorId);
      }
    } catch (e) {
      console.error('[signup] referral Supabase write failed:', e);
    }
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      role, full_name, email, phone, password, referred_by_code,
      firebase_id_token, // present when signing up via Phone OTP (already authed)
      ...roleFields
    } = body as {
      role: Role;
      full_name: string;
      email: string;
      phone: string;
      password: string;
      referred_by_code?: string;
      firebase_id_token?: string; // Phone OTP pre-verified token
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

    // 3. Resolve Firebase Auth user
    //    - Phone OTP path: firebase_id_token already verified client-side — just decode it.
    //      We link the email+password to that existing UID so the user can also log in by email.
    //    - Email/password path: create a new Firebase Auth user as before.
    let userId: string;

    if (firebase_id_token) {
      // ── OTP pre-verified path ─────────────────────────────────────────────
      try {
        const decoded = await adminAuth.verifyIdToken(firebase_id_token);
        userId = decoded.uid;

        // Link email + password to the phone-auth UID so the user can log in either way
        try {
          await adminAuth.updateUser(userId, {
            email,
            password,
            displayName: full_name,
          });
        } catch (updateErr: any) {
          // email-already-exists on a different UID → genuine duplicate
          if (updateErr.code === 'auth/email-already-exists') {
            return NextResponse.json(
              { error: 'An account with this email already exists. Please log in.' },
              { status: 400 },
            );
          }
          // Otherwise non-fatal — phone UID is valid, email link can be retried later
          console.warn('[signup] email link failed (non-fatal):', updateErr.message);
        }

        await adminAuth.setCustomUserClaims(userId, { role });
      } catch (verifyErr: any) {
        return NextResponse.json({ error: 'Phone verification token is invalid or expired.' }, { status: 401 });
      }
    } else {
      // ── Standard email/password path ──────────────────────────────────────
      try {
        const fbUser = await adminAuth.createUser({ email, password, displayName: full_name });
        userId = fbUser.uid;
        await adminAuth.setCustomUserClaims(userId, { role });
      } catch (authErr: any) {
        const msg = authErr.code === 'auth/email-already-exists'
          ? 'An account with this email already exists. Please log in.'
          : (authErr.message || 'Account creation failed.');
        return NextResponse.json({ error: msg }, { status: 400 });
      }
    }

    // Normalised E.164 phone
    const normPhone = phone.startsWith('+') ? phone : `+237${phone.replace(/\D/g, '')}`;

    // Status: users and creators get immediate access
    const immediateRoles: Role[] = ['user', 'creator'];
    const status = immediateRoles.includes(role) ? 'active' : 'pending';

    // 3.5. Write minimal doc to role-specific Firestore collection.
    // The session route resolves roles from these collections as a fallback when
    // custom claims are missing or stale. This write must happen BEFORE the
    // Supabase writes so auth works even if the DB write partially fails.
    try {
      const db = getAdminFirestore();
      if (db) {
        const ROLE_COLLECTION_MAP: Record<string, string> = {
          user:         'users',
          customer:     'users',
          driver:       'drivers',
          vendor:       'vendors',
          agent:        'agents',
          handyman:     'handymen',
          nanny:        'nannies',
          hotel:        'hotels',
          creator:      'creators',
          dispatch:     'dispatch',
          agency:       'agencies',
          bus_operator: 'bus_operators',
          store:        'stores',
          staff:        'staff',
          admin:        'admins',
          superadmin:   'admins',
        };
        const firestoreCollection = ROLE_COLLECTION_MAP[role] ?? 'users';
        await db.collection(firestoreCollection).doc(userId).set({
          uid:       userId,
          email,
          name:      full_name,
          role,
          status,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        }, { merge: true });
      }
    } catch (fsErr) {
      // Non-fatal — custom claims are the primary auth mechanism.
      // Firestore is just a fallback for the session route.
      console.error('[signup] Firestore role collection write failed (non-fatal):', fsErr);
    }

    // Resolve referral code (non-blocking — failure is silent)
    const referral = referred_by_code
      ? await resolveReferralCode(referred_by_code)
      : null;

    // 4. Upsert profiles row
    await admin.from('profiles').upsert({
      id:           userId,
      display_name: full_name,
      phone:        normPhone,
      email,
      role,
      status,
      referred_by:  referral?.creatorId ?? null,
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

        case 'nanny':
          await admin.from('nanny_profiles').insert({
            id:            userId,
            service_type:  roleFields.service_type ?? 'nanny',
            rate_per_hour: Number(roleFields.rate_per_hour) || 0,
            city:          roleFields.city,
            is_available:  false,
            rating:        0,
            is_verified:   false,
          });
          break;

        case 'hotel':
          await admin.from('hotel_profiles').insert({
            id:             userId,
            hotel_name:     roleFields.hotel_name,
            hotel_category: roleFields.hotel_category ?? '3_star',
            total_rooms:    Number(roleFields.total_rooms) || 0,
            address:        roleFields.address ?? '',
            city:           roleFields.city,
            is_active:      false,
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

    // 7. Record referral (fire-and-forget — never blocks the signup response)
    if (referral) {
      recordReferral({
        creatorId:  referral.creatorId,
        userId,
        userName:   full_name,
        userEmail:  email,
        code:       (referred_by_code ?? '').toUpperCase(),
        admin,
      }).catch(e => console.error('[signup] referral record failed:', e));
    }

    // 8. Send welcome email (fire-and-forget)
    try {
      const { sendEmail }        = await import('@/lib/mail/mailgun');
      const { welcomeTemplate }  = await import('@/lib/mail/templates');
      const firstName = full_name.split(' ')[0] || full_name;
      await sendEmail({
        to:           email,
        subject:      `Welcome to EataLyft, ${firstName}!`,
        html:         welcomeTemplate({ name: firstName, role }),
        templateName: 'welcome',
        from:         'noreply',
        variables:    { name: firstName, role },
      });
    } catch (mailErr) {
      console.warn('[signup] welcome email failed (non-fatal):', mailErr);
    }

    // 9. Determine redirect
    const redirectMap: Record<Role, string> = {
      user:     '/user/dashboard',
      vendor:   '/vendor/onboarding',
      driver:   '/driver/onboarding',
      agent:    '/agent/onboarding',
      creator:  '/creator/dashboard',
      handyman: '/handyman/onboarding',
      nanny:    '/nanny/dashboard',
      hotel:    '/hotel/dashboard',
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
