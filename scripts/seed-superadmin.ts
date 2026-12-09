/**
 * Provision the designated super administrator.
 * Firebase Auth is identity-only; MariaDB owns the profile and super_admin role.
 *
 * Usage: npm run seed:admin
 * Existing Firebase users are never silently password-reset.
 * A new Firebase identity requires an explicit SEED_ADMIN_PASSWORD.
 */
import * as dotenv from 'dotenv';
dotenv.config({path:'.env.local'});

import { initializeApp,getApps,cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { withMysqlTransaction,closeMysqlPool } from '../src/lib/db/mysql';
import type { RowDataPacket } from 'mysql2/promise';

async function main(){
  const projectId=process.env.FIREBASE_PROJECT_ID;
  const clientEmail=process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey=process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g,'\n');
  const email=(process.env.SEED_ADMIN_EMAIL||process.env.SUPER_ADMIN_EMAIL||'admin@eatalyft.cm').trim().toLowerCase();
  const password=process.env.SEED_ADMIN_PASSWORD;

  if(!projectId||!clientEmail||!privateKey)throw new Error('Firebase Admin credentials are not configured.');
  let app=getApps()[0];
  if(!app)app=initializeApp({credential:cert({projectId,clientEmail,privateKey})});
  const auth=getAuth(app);

  let user;
  try{user=await auth.getUserByEmail(email);}
  catch(error){
    if((error as {code?:string}).code!=='auth/user-not-found')throw error;
    if(!password)throw new Error('SEED_ADMIN_PASSWORD is required when creating a new Firebase identity.');
    user=await auth.createUser({email,password,displayName:'Super Administrator',emailVerified:true});
  }

  await withMysqlTransaction(async connection=>{
    const [roleRows]=await connection.execute<RowDataPacket[]>(
      "SELECT id FROM roles WHERE slug='super_admin' LIMIT 1 FOR UPDATE",
    );
    if(!roleRows.length)throw new Error('The super_admin role is missing. Apply MariaDB migrations first.');
    const roleId=Number((roleRows[0] as {id:number}).id);
    const [existing]=await connection.execute<RowDataPacket[]>(
      'SELECT uid FROM users WHERE uid=? OR email_normalized=? FOR UPDATE',[user.uid,email],
    );
    if((existing as Array<{uid:string}>).some(row=>row.uid!==user.uid))
      throw new Error('The email is already linked to a different MariaDB identity.');

    await connection.execute(
      `INSERT INTO users (uid,email,email_normalized,phone,full_name,status,email_verified_at,profile_json)
       VALUES (?,?,?,?,'Super Administrator','active',UTC_TIMESTAMP(3),?)
       ON DUPLICATE KEY UPDATE email=VALUES(email),email_normalized=VALUES(email_normalized),
         full_name=VALUES(full_name),status='active',profile_json=VALUES(profile_json),email_verified_at=COALESCE(email_verified_at,UTC_TIMESTAMP(3))`,
      [user.uid,email,email,user.phoneNumber||null,JSON.stringify({mustChangePassword:true,provisionedBy:'seed-superadmin'})],
    );
    await connection.execute(
      `INSERT INTO user_roles (uid,role_id,is_primary,status,assigned_by)
       VALUES (?,?,1,'active',?)
       ON DUPLICATE KEY UPDATE is_primary=1,status='active',assigned_by=VALUES(assigned_by),assigned_at=UTC_TIMESTAMP(3)`,
      [user.uid,roleId,user.uid],
    );
    await connection.execute(
      "INSERT IGNORE INTO wallets (uid,currency,available_balance_minor,total_earned_minor,status) VALUES (?,'XAF',0,0,'active')",
      [user.uid],
    );
    await connection.execute(
      "INSERT IGNORE INTO ledger_accounts (owner_uid,kind,currency,balance_minor,status) VALUES (?,'user_wallet','XAF',0,'active')",
      [user.uid],
    );
    await connection.execute(
      "INSERT INTO audit_logs (actor_uid,action,entity_type,entity_id,metadata) VALUES (?,'super_admin_provisioned','user',?,?)",
      [user.uid,user.uid,JSON.stringify({role:'super_admin'})],
    );
  });

  // Claims are not used for authorization. Keep only a compatibility hint for
  // older clients; MariaDB remains the source of truth.
  const claims=user.customClaims||{};
  await auth.setCustomUserClaims(user.uid,{...claims,role:'super_admin',isSuperAdmin:true});
  console.log('Super administrator provisioned successfully.');
  console.log(`Firebase UID: ${user.uid}`);
  console.log(`Email: ${email}`);
  console.log('MariaDB profile, user_roles, wallet and ledger account are ready.');
  console.log('No password was reset or printed.');
}

main()
  .catch(error=>{console.error('Super-admin provisioning failed:',error instanceof Error?error.message:'unknown');process.exitCode=1;})
  .finally(()=>closeMysqlPool().catch(()=>undefined));
