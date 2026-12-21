/**
 * Firebase-authoritative OTP persistence.
 * OTP plaintext is never stored; only keyed code/phone hashes and metadata are.
 */
import { randomUUID } from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { getAdminFirestore } from '@/lib/firebase-admin';

function db() {
  const value = getAdminFirestore();
  if (!value) throw new Error('FIRESTORE_UNAVAILABLE');
  return value;
}
const dateIso = (v: unknown) => v && typeof (v as {toDate?:()=>Date}).toDate === 'function'
  ? (v as {toDate:()=>Date}).toDate().toISOString()
  : v instanceof Date ? v.toISOString() : typeof v === 'string' ? v : '';
export interface OtpRow {
  id:string; phone_hash:string; phone_masked:string; channel:string; code_hash:string;
  purpose:string; expires_at:string; attempts:number; max_attempts:number; status:string;
  provider_message_id:string|null; delivery_status:string|null; provider_used:string|null;
  ip:string|null; device_id:string|null; created_at:string;
}
function mapOtp(id:string,d:any):OtpRow {
  return {id,phone_hash:d.phone_hash,phone_masked:d.phone_masked,channel:d.channel,code_hash:d.code_hash,
    purpose:d.purpose,expires_at:dateIso(d.expires_at),attempts:Number(d.attempts||0),max_attempts:Number(d.max_attempts||5),
    status:d.status,provider_message_id:d.provider_message_id??null,delivery_status:d.delivery_status??null,
    provider_used:d.provider_used??null,ip:d.ip??null,device_id:d.device_id??null,created_at:dateIso(d.created_at)};
}
export async function latestPendingRequest(phoneHash:string):Promise<OtpRow|null>{
  const s=await db().collection('otp_challenges').where('phone_hash','==',phoneHash).where('status','==','pending').orderBy('created_at','desc').limit(1).get();
  return s.empty?null:mapOtp(s.docs[0].id,s.docs[0].data());
}
export async function insertRequest(row:{phone_hash:string;phone_masked:string;country_code:string|null;channel:string;code_hash:string;purpose:string;expires_at:string;max_attempts:number;ip:string|null;device_id:string|null;provider_used?:string|null}):Promise<OtpRow>{
  const id=randomUUID(),now=Timestamp.now();
  const data={...row,attempts:0,status:'pending',provider_message_id:null,delivery_status:'sent',created_at:now,expires_at:Timestamp.fromDate(new Date(row.expires_at))};
  await db().collection('otp_challenges').doc(id).create(data);
  return mapOtp(id,data);
}
export async function expireOlderPending(phoneHash:string,exceptId:string):Promise<void>{
  const s=await db().collection('otp_challenges').where('phone_hash','==',phoneHash).where('status','==','pending').get();
  const batch=db().batch();for(const d of s.docs)if(d.id!==exceptId)batch.update(d.ref,{status:'expired',updated_at:Timestamp.now()});await batch.commit();
}
export async function bumpAttempts(id:string,attempts:number,dead:boolean):Promise<void>{
  const ref=db().collection('otp_challenges').doc(id);
  await db().runTransaction(async tx=>{const s=await tx.get(ref);if(!s.exists||s.data()?.status!=='pending')throw new Error('OTP_STATE_CONFLICT');tx.update(ref,{attempts,status:dead?'failed':'pending',updated_at:Timestamp.now()});});
}
async function mark(id:string,status:string){const ref=db().collection('otp_challenges').doc(id);await db().runTransaction(async tx=>{const s=await tx.get(ref);if(s.exists&&s.data()?.status==='pending')tx.update(ref,{status,updated_at:Timestamp.now()});});}
export const markVerified=(id:string)=>mark(id,'verified');
export const markExpired=(id:string)=>mark(id,'expired');
export async function updateDelivery(providerMessageId:string,patch:{delivery_status:string;delivery_error?:string|null}):Promise<void>{
 const s=await db().collection('otp_challenges').where('provider_message_id','==',providerMessageId).limit(10).get();const b=db().batch();s.docs.forEach(d=>b.update(d.ref,patch));await b.commit();
}
export async function countRecentSends(phoneHash:string,sinceIso:string):Promise<number>{const s=await db().collection('otp_challenges').where('phone_hash','==',phoneHash).where('created_at','>=',Timestamp.fromDate(new Date(sinceIso))).count().get();return s.data().count;}
export async function countDeviceSends(deviceId:string,sinceIso:string):Promise<number>{const s=await db().collection('otp_challenges').where('device_id','==',deviceId).where('created_at','>=',Timestamp.fromDate(new Date(sinceIso))).count().get();return s.data().count;}
export async function countSendsToday():Promise<number>{const start=new Date();start.setUTCHours(0,0,0,0);const s=await db().collection('otp_challenges').where('created_at','>=',Timestamp.fromDate(start)).count().get();return s.data().count;}
export async function countSendsByCountryToday():Promise<Array<{country:string;count:number}>>{const start=new Date();start.setUTCHours(0,0,0,0);const s=await db().collection('otp_challenges').where('created_at','>=',Timestamp.fromDate(start)).get();const counts=new Map<string,number>();s.docs.forEach(d=>{const c=String(d.data().country_code||'??');counts.set(c,(counts.get(c)||0)+1);});return [...counts].map(([country,count])=>({country,count})).sort((a,b)=>b.count-a.count);}
export interface BlockRow{subject_type:string;subject_value:string;reason:string;blocked_until:string;strike_count:number;}
const blockId=(t:string,v:string)=>Buffer.from(t+':'+v).toString('base64url');
export async function activeBlock(type:string,value:string):Promise<BlockRow|null>{const s=await db().collection('otp_rate_limits').doc(blockId(type,value)).get();if(!s.exists)return null;const d=s.data()!;if(dateIso(d.blocked_until)&&new Date(dateIso(d.blocked_until)).getTime()<=Date.now())return null;return{subject_type:type,subject_value:value,reason:d.reason,blocked_until:dateIso(d.blocked_until),strike_count:Number(d.strike_count||0)};}
export async function recordStrike(type:string,value:string,reason:string,hours:number):Promise<BlockRow>{const ref=db().collection('otp_rate_limits').doc(blockId(type,value));const until=new Date(Date.now()+hours*3600000);await db().runTransaction(async tx=>{const s=await tx.get(ref);tx.set(ref,{subject_type:type,subject_value:value,reason,blocked_until:Timestamp.fromDate(until),strike_count:Number(s.data()?.strike_count||0)+1,updated_at:Timestamp.now()},{merge:true});});return{subject_type:type,subject_value:value,reason,blocked_until:until.toISOString(),strike_count:1};}
export async function clearBlock(type:string,value:string):Promise<void>{await db().collection('otp_rate_limits').doc(blockId(type,value)).delete();}
export interface SignupSessionRow{phone:string;token_hash:string;state:string;expires_at:string;profile?:Record<string,unknown>|null;}
export async function getSignupSession(phone:string):Promise<SignupSessionRow|null>{const s=await db().collection('otp_signup_sessions').doc(phone).get();if(!s.exists)return null;const d=s.data()!;return{phone,token_hash:d.token_hash,state:d.state,expires_at:dateIso(d.expires_at),profile:d.profile??null};}
export async function putSignupSession(row:{phone:string;token_hash:string;state:string;expires_at:string;profile?:Record<string,unknown>|null}):Promise<void>{await db().collection('otp_signup_sessions').doc(row.phone).set({...row,expires_at:Timestamp.fromDate(new Date(row.expires_at)),updated_at:Timestamp.now()},{merge:true});}
export async function updateSignupProfile(phone:string,row:{token_hash:string;state:string;profile:Record<string,unknown>;expires_at:string}):Promise<void>{const ref=db().collection('otp_signup_sessions').doc(phone);await db().runTransaction(async tx=>{const s=await tx.get(ref);if(!s.exists)throw new Error('SIGNUP_SESSION_NOT_FOUND');tx.update(ref,{...row,expires_at:Timestamp.fromDate(new Date(row.expires_at)),updated_at:Timestamp.now()});});}
export async function deleteSignupSession(phone:string):Promise<void>{await db().collection('otp_signup_sessions').doc(phone).delete();}
export async function isReserved(phone:string):Promise<{reserved:boolean;reason:string|null}>{const s=await db().collection('otp_phone_reservations').doc(phone).get();return s.exists?{reserved:true,reason:String(s.data()?.reason||'registered')}:{reserved:false,reason:null};}
export async function reservePhone(phone:string,reason:'registered'|'deleted'|'blocked'):Promise<void>{await db().collection('otp_phone_reservations').doc(phone).set({reason,updated_at:Timestamp.now()},{merge:true});}
