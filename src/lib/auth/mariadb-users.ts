import type { RowDataPacket } from 'mysql2/promise';
import { withMysqlTransaction } from '@/lib/db/mysql';

export interface FirebaseProfileInput {
  uid: string;
  email?: string | null;
  phone?: string | null;
  fullName?: string | null;
  role?: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  status?: 'active'|'pending';
  profile?: Record<string, unknown>;
  assignedBy?: string | null;
}

/**
 * Synchronises an already-authenticated Firebase identity into MariaDB.
 * Firebase Auth owns credentials; MariaDB owns profile, role, wallet and access state.
 */
export async function ensureFirebaseUserProfile(input: FirebaseProfileInput) {
  if (!input.uid || input.uid.length > 128) throw new Error('INVALID_FIREBASE_UID');
  const roleSlug = input.role || 'rider';
  const fullName = (input.fullName || input.email || input.phone || input.uid).trim().slice(0,160);
  const email = input.email?.trim().toLowerCase() || null;
  const emailNormalized = email;
  const profileJson = input.profile ? JSON.stringify(input.profile) : null;
  const phone = input.phone?.trim() || null;

  return withMysqlTransaction(async connection => {
    const [identityRows] = await connection.execute(
      `SELECT uid FROM users
       WHERE uid=? OR (? IS NOT NULL AND email_normalized=?) OR (? IS NOT NULL AND phone=?)
       FOR UPDATE`,
      [input.uid,email,email,phone,phone],
    );
    if ((identityRows as RowDataPacket[]).some(row => row.uid !== input.uid)) {
      throw new Error('FIREBASE_IDENTITY_CONFLICT');
    }
    const ownProfile = (identityRows as RowDataPacket[]).some(row => row.uid === input.uid);
    if (ownProfile) {
      await connection.execute(
        `UPDATE users SET
          email=COALESCE(?,email),email_normalized=COALESCE(?,email_normalized),
          phone=COALESCE(?,phone),full_name=?,profile_json=COALESCE(?,profile_json),
          status=IF(status='pending' AND ?='active','active',status),
          email_verified_at=COALESCE(email_verified_at,IF(?,UTC_TIMESTAMP(3),NULL)),
          phone_verified_at=COALESCE(phone_verified_at,IF(?,UTC_TIMESTAMP(3),NULL)),
          updated_at=UTC_TIMESTAMP(3)
         WHERE uid=?`,
        [email,emailNormalized,phone,fullName,profileJson,input.status || 'active',input.emailVerified ? 1 : 0,
         input.phoneVerified ? 1 : 0,input.uid],
      );
    } else {
      await connection.execute(
        `INSERT INTO users
          (uid,email,email_normalized,phone,full_name,status,email_verified_at,phone_verified_at,profile_json)
         VALUES (?,?,?,?,?,?,IF(?,UTC_TIMESTAMP(3),NULL),IF(?,UTC_TIMESTAMP(3),NULL),?)`,
        [input.uid,email,emailNormalized,phone,fullName,input.status || 'active',input.emailVerified ? 1 : 0,
         input.phoneVerified ? 1 : 0,profileJson],
      );
    }

    const [userRows] = await connection.execute<RowDataPacket[]>(
      'SELECT status FROM users WHERE uid=? FOR UPDATE',[input.uid],
    );
    if (!userRows[0] || !['active','pending'].includes(String(userRows[0].status))) throw new Error('USER_ACCOUNT_INACTIVE');

    const [roleRows] = await connection.execute<RowDataPacket[]>(
      'SELECT id FROM roles WHERE slug=? LIMIT 1',[roleSlug],
    );
    if (!roleRows[0]) throw new Error(`UNKNOWN_ROLE: ${roleSlug}`);
    await connection.execute(
      `INSERT IGNORE INTO user_roles (uid,role_id,is_primary,status,assigned_by)
       VALUES (?,?,1,'active',?)`,
      [input.uid,roleRows[0].id,input.assignedBy || null],
    );

    await connection.execute(
      `INSERT IGNORE INTO wallets (uid,currency,available_balance_minor,total_earned_minor,status)
       VALUES (?,'XAF',0,0,'active')`,[input.uid],
    );
    const accountKind = roleSlug === 'agency' ? 'agency_wallet' : 'user_wallet';
    await connection.execute(
      `INSERT IGNORE INTO ledger_accounts (owner_uid,kind,currency,balance_minor,status)
       VALUES (?,?,'XAF',0,'active')`,[input.uid,accountKind],
    );

    return { uid:input.uid, role:roleSlug, status:String(userRows[0].status) as 'active'|'pending' };
  });
}
