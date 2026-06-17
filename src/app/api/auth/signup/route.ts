import { NextRequest, NextResponse } from 'next/server';
import { getAdminFirestore } from '@/lib/firebase-admin';
import { adminAuth } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { VALID_ROLES, generateReferralCode } from '@/lib/auth/roles';
import type { Role } from '@/lib/auth/roles';

// Role → Firestore collection mapping
const ROLE_COLLECTION_MAP: Record<string, string> = {
  user:         'users',
  customer:     'users',
  driver:       'drivers',
  vendor:       'vendors',
  agent:        'delivery_agents',
  handyman:     'handymen',
  nanny:        'nannies',
  hotel:        'hotels',
  creator:      'creators',
  dispatch:     'dispatch',
  agency:       'agencies',
  bus_operator: 'bus_operators',
  store:        'stores',
  shop:         'shops',
  staff:        'staff',
  admin:        'admins',
  superadmin:   'admins',
  ledger:       'accountants',
};

/** Resolve a referral code to the creator who owns it — Firestore only. */
async function resolveReferralCode(
  code: string,
): Promise<{ creatorId: string; creatorName: string } | null> {
  if (!code || code.length < 3) return null;
  const upper = code.toUpperCase();
  try {
    const db = getAdminFirestore();
    if (!db) return null;

    // 1. Check promo_codes collection
    const promoSnap = await db.collection('promo_codes').doc(upper).get();
    if (promoSnap.exists) {
      const d = promoSnap.data()!;
      if (d.isActive && d.type === 'creator_referral' && d.creatorId) {
        const cs = await db.collection('influencers').doc(d.creatorId).get();
        const cd = cs.data();
        return { creatorId: d.creatorId, creatorName: cd?.name || cd?.handle || 'creator' };
      }
    }

    // 2. Check influencers collection by referralCode field
    const influencerSnap = await db
      .collection('influencers')
      .where('referralCode', '==', upper)
      .limit(1)
      .get();
    if (!influencerSnap.empty) {
      const doc = influencerSnap.docs[0];
      const data = doc.data();
      return { creatorId: doc.id, creatorName: data.name || data.handle || 'creator' };
    }

    // 3. Check creators collection
    const creatorSnap = await db
      .collection('creators')
      .where('referralCode', '==', upper)
      .limit(1)
      .get();
    if (!creatorSnap.empty) {
      const doc = creatorSnap.docs[0];
      const data = doc.data();
      return { creatorId: doc.id, creatorName: data.name || data.handle || 'creator' };
    }
  } catch (_) {}
  return null;
}

/** Record a new referral in Firestore only. */
async function recordReferral(opts: {
  creatorId: string;
  userId: string;
  userName: string;
  userEmail: string;
  code: string;
}) {
  const { creatorId, userId, userName, userEmail, code } = opts;
  try {
    const db = getAdminFirestore();
    if (!db) return;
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
  } catch (e) {
    console.error('[signup] referral Firestore write failed:', e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      role, full_name, email, phone, password, referred_by_code,
      firebase_id_token,
      ...roleFields
    } = body as {
      role: Role;
      full_name: string;
      email: string;
      phone: string;
      password: string;
      referred_by_code?: string;
      firebase_id_token?: string;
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

    // 3. Resolve Firebase Auth user
    let userId: string;

    if (firebase_id_token) {
      // OTP pre-verified path — link email+password to the phone-auth UID
      try {
        const decoded = await adminAuth.verifyIdToken(firebase_id_token);
        userId = decoded.uid;
        try {
          await adminAuth.updateUser(userId, { email, password, displayName: full_name });
        } catch (updateErr: any) {
          if (updateErr.code === 'auth/email-already-exists') {
            return NextResponse.json(
              { error: 'An account with this email already exists. Please log in.' },
              { status: 400 },
            );
          }
          console.warn('[signup] email link failed (non-fatal):', updateErr.message);
        }
        await adminAuth.setCustomUserClaims(userId, { role });
      } catch {
        return NextResponse.json(
          { error: 'Phone verification token is invalid or expired.' },
          { status: 401 },
        );
      }
    } else {
      // Standard email/password path
      try {
        const fbUser = await adminAuth.createUser({ email, password, displayName: full_name });
        userId = fbUser.uid;
        await adminAuth.setCustomUserClaims(userId, { role });
      } catch (authErr: any) {
        const msg =
          authErr.code === 'auth/email-already-exists'
            ? 'An account with this email already exists. Please log in.'
            : (authErr.message || 'Account creation failed.');
        return NextResponse.json({ error: msg }, { status: 400 });
      }
    }

    const normPhone = phone?.startsWith('+') ? phone : `+237${(phone ?? '').replace(/\D/g, '')}`;
    const immediateRoles: string[] = ['user', 'customer', 'creator'];
    const status = immediateRoles.includes(role) ? 'active' : 'pending';

    // 4. Write full profile to Firestore role collection
    const db = getAdminFirestore();
    if (!db) {
      return NextResponse.json({ error: 'Server configuration error.' }, { status: 500 });
    }

    const firestoreCollection = ROLE_COLLECTION_MAP[role] ?? 'users';

    // Base profile fields
    const profileDoc: Record<string, unknown> = {
      uid:       userId,
      email,
      name:      full_name,
      phone:     normPhone,
      role,
      status,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    // Role-specific extra fields merged into the same document
    switch (role) {
      case 'vendor':
        Object.assign(profileDoc, {
          businessName: roleFields.business_name,
          businessType: roleFields.business_type,
          address:      roleFields.address,
          city:         roleFields.city,
          description:  roleFields.description ?? '',
          isOpen:       false,
          rating:       0,
        });
        break;

      case 'driver':
        Object.assign(profileDoc, {
          vehicleType:  roleFields.vehicle_type,
          vehiclePlate: roleFields.vehicle_plate,
          vehicleMake:  roleFields.vehicle_make ?? '',
          idNumber:     roleFields.id_number,
          city:         roleFields.city,
          isAvailable:  false,
          isVerified:   false,
          rating:       0,
          totalRides:   0,
        });
        break;

      case 'agent':
        Object.assign(profileDoc, {
          agentId:      userId,
          vehicleType:  roleFields.vehicle_type,
          zone:         roleFields.zone ?? roleFields.city ?? '',
          city:         roleFields.city,
          isOnline:     false,
          isAvailable:  false,
          todayDeliveries: 0,
          todayEarnings:   0,
          rating:       0,
        });
        break;

      case 'creator': {
        const refCode =
          (roleFields.referral_code as string)?.trim() || generateReferralCode(full_name);
        Object.assign(profileDoc, {
          referralCode:   refCode,
          platform:       roleFields.platform,
          audienceSize:   roleFields.audience_size ?? '',
          tier:           'bronze',
          totalReferrals: 0,
        });
        break;
      }

      case 'handyman':
        Object.assign(profileDoc, {
          services:      Array.isArray(roleFields.services)
            ? roleFields.services
            : [roleFields.services],
          experienceYrs: Number(roleFields.experience_yrs) || 0,
          ratePerHour:   Number(roleFields.rate_per_hour) || 0,
          city:          roleFields.city,
          isAvailable:   false,
          rating:        0,
        });
        break;

      case 'nanny':
        Object.assign(profileDoc, {
          serviceType: roleFields.service_type ?? 'nanny',
          ratePerHour: Number(roleFields.rate_per_hour) || 0,
          city:        roleFields.city,
          isAvailable: false,
          rating:      0,
          isVerified:  false,
        });
        break;

      case 'hotel':
        Object.assign(profileDoc, {
          hotelName:     roleFields.hotel_name,
          hotelCategory: roleFields.hotel_category ?? '3_star',
          totalRooms:    Number(roleFields.total_rooms) || 0,
          address:       roleFields.address ?? '',
          city:          roleFields.city,
          isActive:      false,
          rating:        0,
        });
        break;

      case 'dispatch':
        Object.assign(profileDoc, {
          employeeId: roleFields.employee_id ?? '',
          department: roleFields.department,
        });
        break;

      case 'ledger':
        Object.assign(profileDoc, {
          employeeId: roleFields.employee_id ?? '',
          department: roleFields.department,
        });
        break;

      case 'admin':
        Object.assign(profileDoc, {
          department:  roleFields.department,
          permissions: [],
          isSuper:     false,
        });
        break;

      default:
        break;
    }

    try {
      await db.collection(firestoreCollection).doc(userId).set(profileDoc, { merge: true });
    } catch (fsErr) {
      console.error('[signup] Firestore profile write failed:', fsErr);
      return NextResponse.json(
        { error: 'Profile setup failed. Please try again.' },
        { status: 500 },
      );
    }

    // 5. Create wallet in Firestore
    try {
      await db.collection('wallets').doc(userId).set({
        uid:       userId,
        balance:   0,
        points:    0,
        currency:  'XAF',
        createdAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    } catch (walletErr) {
      console.warn('[signup] Firestore wallet creation failed (non-fatal):', walletErr);
    }

    // 6. Resolve and record referral (Firestore only, fire-and-forget)
    if (referred_by_code) {
      resolveReferralCode(referred_by_code)
        .then(referral => {
          if (referral) {
            return recordReferral({
              creatorId: referral.creatorId,
              userId,
              userName:  full_name,
              userEmail: email,
              code:      referred_by_code.toUpperCase(),
            });
          }
        })
        .catch(e => console.error('[signup] referral handling failed:', e));
    }

    // 7. Send welcome email (fire-and-forget)
    import('@/lib/mail/mailgun')
      .then(({ sendEmail }) =>
        import('@/lib/mail/templates').then(({ welcomeTemplate }) => {
          const firstName = full_name.split(' ')[0] || full_name;
          return sendEmail({
            to:           email,
            subject:      `Welcome to EataLyft, ${firstName}!`,
            html:         welcomeTemplate({ name: firstName, role }),
            templateName: 'welcome',
            from:         'noreply',
            variables:    { name: firstName, role },
          });
        }),
      )
      .catch(e => console.warn('[signup] welcome email failed (non-fatal):', e));

    // 8. Determine redirect
    const redirectMap: Partial<Record<string, string>> = {
      user:         '/user/dashboard',
      customer:     '/user/dashboard',
      vendor:       '/vendor/onboarding',
      driver:       '/driver/onboarding',
      agent:        '/agent/onboarding',
      creator:      '/creator/dashboard',
      handyman:     '/handyman/onboarding',
      nanny:        '/nanny/dashboard',
      hotel:        '/hotel/dashboard',
      dispatch:     '/dispatch/dashboard',
      ledger:       '/ledger/dashboard',
      bus_operator: '/agency/dashboard',
      admin:        '/admin/dashboard',
      superadmin:   '/admin/dashboard',
    };

    return NextResponse.json({
      success:    true,
      role,
      redirectTo: redirectMap[role] ?? `/${role}/dashboard`,
    });

  } catch (err) {
    console.error('[signup] unexpected error:', err);
    return NextResponse.json({ error: 'Unexpected server error.' }, { status: 500 });
  }
}
