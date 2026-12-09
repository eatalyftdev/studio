/**
 * Returns the authenticated user's application profile and authoritative wallet balance from MariaDB.
 */
import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth } from '@/lib/auth/guards';
import { getBalance } from '@/lib/auth/wallet-service';
import { dbQuery } from '@/lib/db/mysql';
import type { RowDataPacket } from 'mysql2/promise';

export const runtime='nodejs';
export const dynamic='force-dynamic';

export const GET=verifyAuth(async (_request:NextRequest,auth)=>{
  try{
    const rows=await dbQuery<(RowDataPacket & {
      uid:string;email:string|null;phone:string|null;full_name:string;status:string;
      profile_json:unknown;role_slug:string;
    })[]>(
      `SELECT u.uid,u.email,u.phone,u.full_name,u.status,u.profile_json,r.slug AS role_slug
       FROM users u
       INNER JOIN user_roles ur ON ur.uid=u.uid AND ur.status='active'
       INNER JOIN roles r ON r.id=ur.role_id
       WHERE u.uid=? AND r.slug=? AND u.status='active'
       LIMIT 1`,
      [auth.uid,auth.role],
    );
    const row=rows[0];
    if(!row)return NextResponse.json({error:'NOT_FOUND',message:'Active MariaDB user profile not found.'},{status:404});
    let profile=row.profile_json;
    if(typeof profile==='string'){try{profile=JSON.parse(profile);}catch{profile={};}}
    const balance=await getBalance(auth.uid);
    return NextResponse.json({
      uid:row.uid,role:row.role_slug,email:row.email||'',fullName:row.full_name,phone:row.phone||'',
      status:row.status,profile:profile||{},wallet:{balance,currency:'XAF'},
    });
  }catch(error){
    console.error('[/api/v2/auth/me]',error);
    return NextResponse.json({error:'PROFILE_UNAVAILABLE'},{status:503});
  }
});

export function OPTIONS(){return new NextResponse(null,{status:204,headers:{Allow:'GET, OPTIONS'}});}
