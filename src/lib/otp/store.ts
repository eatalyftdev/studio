/**
 * MariaDB OTP/signup persistence. No OTP state is written to Supabase or Firestore.
 * Plaintext OTP codes and phone numbers are never persisted in otp_requests;
 * only keyed hashes and masked display values are stored.
 */
import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery, dbExecute } from '@/lib/db/mysql';

const iso = (value: Date | string | null | undefined): string =>
  value instanceof Date ? value.toISOString() : value ? new Date(value).toISOString() : '';

export interface OtpRow {
  id: string;
  phone_hash: string;
  phone_masked: string;
  channel: string;
  code_hash: string;
  purpose: string;
  expires_at: string;
  attempts: number;
  max_attempts: number;
  status: string;
  provider_message_id: string | null;
  delivery_status: string | null;
  provider_used: string | null;
  ip: string | null;
  device_id: string | null;
  created_at: string;
}

type OtpDbRow = RowDataPacket & OtpRow & { expires_at: Date|string; created_at: Date|string };

function mapOtp(row: OtpDbRow): OtpRow {
  return { ...row, expires_at: iso(row.expires_at), created_at: iso(row.created_at) };
}

export async function latestPendingRequest(phoneHash: string): Promise<OtpRow | null> {
  const rows = await dbQuery<OtpDbRow[]>(
    `SELECT id,phone_hash,phone_masked,channel,code_hash,purpose,expires_at,attempts,max_attempts,
            status,provider_message_id,delivery_status,provider_used,ip,device_id,created_at
     FROM otp_requests WHERE phone_hash=? AND status='pending'
     ORDER BY created_at DESC LIMIT 1`,
    [phoneHash],
  );
  return rows[0] ? mapOtp(rows[0]) : null;
}

export async function insertRequest(row: {
  phone_hash: string; phone_masked: string; country_code: string | null; channel: string;
  code_hash: string; purpose: string; expires_at: string; max_attempts: number;
  ip: string | null; device_id: string | null; provider_used?: string | null;
}): Promise<OtpRow> {
  const id = randomUUID();
  await dbExecute(
    `INSERT INTO otp_requests
      (id,phone_hash,phone_masked,country_code,channel,code_hash,purpose,expires_at,max_attempts,ip,device_id,provider_used)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id,row.phone_hash,row.phone_masked,row.country_code,row.channel,row.code_hash,row.purpose,
     new Date(row.expires_at),row.max_attempts,row.ip,row.device_id,row.provider_used ?? null],
  );
  const rows = await dbQuery<OtpDbRow[]>(
    `SELECT id,phone_hash,phone_masked,channel,code_hash,purpose,expires_at,attempts,max_attempts,
            status,provider_message_id,delivery_status,provider_used,ip,device_id,created_at
     FROM otp_requests WHERE id=? LIMIT 1`,[id],
  );
  if (!rows[0]) throw new Error('OTP_STORE_FAILED');
  return mapOtp(rows[0]);
}

export async function expireOlderPending(phoneHash: string, exceptId: string): Promise<void> {
  await dbExecute(
    `UPDATE otp_requests SET status='expired'
     WHERE phone_hash=? AND status='pending' AND id<>?`,[phoneHash,exceptId],
  );
}

export async function bumpAttempts(id: string, attempts: number, dead: boolean): Promise<void> {
  await dbExecute(
    'UPDATE otp_requests SET attempts=?,status=? WHERE id=? AND status=\'pending\'',
    [attempts,dead?'failed':'pending',id],
  );
}

export async function markVerified(id: string): Promise<void> {
  await dbExecute("UPDATE otp_requests SET status='verified' WHERE id=? AND status='pending'",[id]);
}

export async function markExpired(id: string): Promise<void> {
  await dbExecute("UPDATE otp_requests SET status='expired' WHERE id=? AND status='pending'",[id]);
}

export async function updateDelivery(providerMessageId: string, patch: { delivery_status: string; delivery_error?: string | null }): Promise<void> {
  await dbExecute(
    'UPDATE otp_requests SET delivery_status=?,delivery_error=? WHERE provider_message_id=?',
    [patch.delivery_status,patch.delivery_error ?? null,providerMessageId],
  );
}

export async function countRecentSends(phoneHash: string, sinceIso: string): Promise<number> {
  const rows = await dbQuery<(RowDataPacket & { total:number|string })[]>(
    'SELECT COUNT(*) AS total FROM otp_requests WHERE phone_hash=? AND created_at>=?',
    [phoneHash,new Date(sinceIso)],
  );
  return Number(rows[0]?.total ?? 0);
}

export async function countDeviceSends(deviceId: string, sinceIso: string): Promise<number> {
  const rows = await dbQuery<(RowDataPacket & { total:number|string })[]>(
    'SELECT COUNT(*) AS total FROM otp_requests WHERE device_id=? AND created_at>=?',
    [deviceId,new Date(sinceIso)],
  );
  return Number(rows[0]?.total ?? 0);
}

export async function countSendsToday(): Promise<number> {
  const rows = await dbQuery<(RowDataPacket & { total:number|string })[]>(
    'SELECT COUNT(*) AS total FROM otp_requests WHERE created_at>=UTC_DATE()',
  );
  return Number(rows[0]?.total ?? 0);
}

export async function countSendsByCountryToday(): Promise<Array<{ country:string; count:number }>> {
  const rows = await dbQuery<(RowDataPacket & { country_code:string|null; total:number|string })[]>(
    `SELECT country_code,COUNT(*) AS total FROM otp_requests
     WHERE created_at>=UTC_DATE() GROUP BY country_code ORDER BY total DESC`,
  );
  return rows.map(row=>({country:row.country_code || '??',count:Number(row.total)}));
}

export interface BlockRow {
  subject_type: string; subject_value: string; reason: string;
  blocked_until: string; strike_count: number;
}

type BlockDbRow = RowDataPacket & BlockRow & { blocked_until:Date|string };

export async function activeBlock(subjectType: string, subjectValue: string): Promise<BlockRow | null> {
  const rows=await dbQuery<BlockDbRow[]>(
    'SELECT subject_type,subject_value,reason,blocked_until,strike_count FROM otp_blocks WHERE subject_type=? AND subject_value=? LIMIT 1',
    [subjectType,subjectValue],
  );
  if(!rows[0])return null;
  return {...rows[0],blocked_until:iso(rows[0].blocked_until)};
}

export async function recordStrike(subjectType: string, subjectValue: string, reason: string, blockHours: number): Promise<BlockRow> {
  const until=new Date(Date.now()+blockHours*3_600_000);
  await dbExecute(
    `INSERT INTO otp_blocks (subject_type,subject_value,reason,blocked_until,strike_count)
     VALUES (?,?,?,?,1)
     ON DUPLICATE KEY UPDATE reason=VALUES(reason),blocked_until=VALUES(blocked_until),
       strike_count=strike_count+1,updated_at=UTC_TIMESTAMP(3)`,
    [subjectType,subjectValue,reason,until],
  );
  const row=await activeBlock(subjectType,subjectValue);
  if(!row)throw new Error('BLOCK_STORE_FAILED');
  return row;
}

export async function clearBlock(subjectType: string, subjectValue: string): Promise<void> {
  await dbExecute('DELETE FROM otp_blocks WHERE subject_type=? AND subject_value=?',[subjectType,subjectValue]);
}

export interface SignupSessionRow {
  phone: string; token_hash: string; state: string; expires_at: string;
  profile?: Record<string,unknown>|null;
}

type SignupDbRow = RowDataPacket & {
  phone:string;token_hash:string;state:string;expires_at:Date|string;profile_json:unknown;
};

export async function getSignupSession(phoneDigits: string): Promise<SignupSessionRow | null> {
  const rows=await dbQuery<SignupDbRow[]>(
    'SELECT phone,token_hash,state,expires_at,profile_json FROM signup_sessions WHERE phone=? LIMIT 1',
    [phoneDigits],
  );
  const row=rows[0];
  if(!row)return null;
  let profile:Record<string,unknown>|null=null;
  if(row.profile_json && typeof row.profile_json==='object')profile=row.profile_json as Record<string,unknown>;
  else if(typeof row.profile_json==='string'){try{profile=JSON.parse(row.profile_json) as Record<string,unknown>;}catch{profile=null;}}
  return {phone:row.phone,token_hash:row.token_hash,state:row.state,expires_at:iso(row.expires_at),profile};
}

export async function putSignupSession(row: {
  phone:string;token_hash:string;state:string;expires_at:string;profile?:Record<string,unknown>|null;
}): Promise<void> {
  await dbExecute(
    `INSERT INTO signup_sessions (phone,token_hash,state,profile_json,expires_at)
     VALUES (?,?,?,?,?)
     ON DUPLICATE KEY UPDATE token_hash=VALUES(token_hash),state=VALUES(state),
       profile_json=VALUES(profile_json),expires_at=VALUES(expires_at),updated_at=UTC_TIMESTAMP(3)`,
    [row.phone,row.token_hash,row.state,row.profile?JSON.stringify(row.profile):null,new Date(row.expires_at)],
  );
}

export async function updateSignupProfile(phone:string, row:{
  token_hash:string;state:string;profile:Record<string,unknown>;expires_at:string;
}):Promise<void>{
  const result=await dbExecute(
    `UPDATE signup_sessions SET token_hash=?,state=?,profile_json=?,expires_at=?,updated_at=UTC_TIMESTAMP(3)
     WHERE phone=?`,
    [row.token_hash,row.state,JSON.stringify(row.profile),new Date(row.expires_at),phone],
  );
  if(result.affectedRows!==1)throw new Error('SIGNUP_SESSION_NOT_FOUND');
}

export async function deleteSignupSession(phoneDigits: string): Promise<void> {
  await dbExecute('DELETE FROM signup_sessions WHERE phone=?',[phoneDigits]);
}

export async function isReserved(phoneDigits: string): Promise<{reserved:boolean;reason:string|null}> {
  const rows=await dbQuery<(RowDataPacket & {reason:string})[]>(
    'SELECT reason FROM reserved_phones WHERE phone=? LIMIT 1',[phoneDigits],
  );
  return rows[0]?{reserved:true,reason:rows[0].reason}:{reserved:false,reason:null};
}

export async function reservePhone(phoneDigits: string, reason:'registered'|'deleted'|'blocked'):Promise<void>{
  await dbExecute(
    `INSERT INTO reserved_phones (phone,reason) VALUES (?,?)
     ON DUPLICATE KEY UPDATE reason=VALUES(reason)`,
    [phoneDigits,reason],
  );
}
