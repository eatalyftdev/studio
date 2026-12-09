/**
 * MariaDB session repository. Refresh tokens are stored only as SHA-256 hashes.
 */
import { createHash } from 'node:crypto';
import { randomUUID } from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { dbQuery, dbExecute } from '@/lib/db/mysql';
import type { SessionDoc, UserRole } from './types';
import { REFRESH_TTL } from './types';

const hashToken = (token:string) => createHash('sha256').update(token).digest('hex');

export interface CreateSessionOpts {
  uid:string; role:UserRole; refreshToken:string; ipAddress?:string; deviceInfo?:string;
}

export async function createSession(opts:CreateSessionOpts):Promise<string> {
  const sessionId=randomUUID();
  const expiresAt=new Date(Date.now()+REFRESH_TTL*1000);
  await dbExecute(
    `INSERT INTO user_sessions (id,uid,role_slug,refresh_token_hash,user_agent,ip_address,expires_at)
     VALUES (?,?,?,?,?,?,?)`,
    [sessionId,opts.uid,opts.role,hashToken(opts.refreshToken),opts.deviceInfo?.slice(0,512) || null,
     opts.ipAddress || null,expiresAt],
  );
  return sessionId;
}

type SessionRow = RowDataPacket & {
  id:string; uid:string; role_slug:string; refresh_token_hash:string|null; user_agent:string|null;
  ip_address:string|null; expires_at:Date|string; revoked_at:Date|null; created_at:Date;
};

export async function getSession(sessionId:string):Promise<SessionDoc|null> {
  const rows=await dbQuery<SessionRow[]>(
    'SELECT id,uid,role_slug,refresh_token_hash,user_agent,ip_address,expires_at,revoked_at,created_at FROM user_sessions WHERE id=? LIMIT 1',
    [sessionId],
  );
  const row=rows[0];
  if(!row)return null;
  const expiry=new Date(row.expires_at).getTime();
  return {
    sessionId:row.id,uid:row.uid,role:row.role_slug as UserRole,
    refreshToken:row.refresh_token_hash || '',
    expiresAt:Math.floor(expiry/1000),
    createdAt:row.created_at,
    ipAddress:row.ip_address || undefined,
    deviceInfo:row.user_agent || undefined,
    revoked:Boolean(row.revoked_at),
  };
}

export async function validateSession(sessionId:string):Promise<SessionDoc|null> {
  const session=await getSession(sessionId);
  if(!session || session.revoked || session.expiresAt < Math.floor(Date.now()/1000))return null;
  return session;
}

export async function rotateRefreshToken(sessionId:string,newRefreshToken:string):Promise<void> {
  const result=await dbExecute(
    `UPDATE user_sessions SET refresh_token_hash=?,expires_at=?
     WHERE id=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP(3)`,
    [hashToken(newRefreshToken),new Date(Date.now()+REFRESH_TTL*1000),sessionId],
  );
  if(result.affectedRows!==1)throw new Error('SESSION_NOT_ACTIVE');
}

export async function revokeSession(sessionId:string):Promise<void> {
  await dbExecute('UPDATE user_sessions SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP(3)) WHERE id=?',[sessionId]);
}

export async function revokeAllSessions(uid:string):Promise<void> {
  await dbExecute(
    'UPDATE user_sessions SET revoked_at=COALESCE(revoked_at,UTC_TIMESTAMP(3)) WHERE uid=? AND revoked_at IS NULL',
    [uid],
  );
}

export function hashRefreshToken(token:string):string { return hashToken(token); }
