import { NextRequest,NextResponse } from 'next/server';
import { z } from 'zod';
import { getClientIp,handleCors,rateLimitResponse,serverRateLimit } from '@/lib/api-auth';
import { SESSION_COOKIE,buildCookieAttributes } from '@/lib/session-jwt';
import { OtpFlowError,loginWithVerifiedPhone } from '@/lib/otp/flow';

export const runtime='nodejs';
export const dynamic='force-dynamic';

const BodySchema=z.object({signupToken:z.string().min(10),platform:z.enum(['web','mobile']).optional()});

export async function POST(request:NextRequest){
  const preflight=handleCors(request);if(preflight)return preflight;
  const ip=getClientIp(request);
  const limit=serverRateLimit(ip,'/api/auth/otp/login',10,60_000);
  if(!limit.allowed)return rateLimitResponse(limit.resetAt);
  let raw:unknown;
  try{raw=await request.json();}catch{return NextResponse.json({error:'INVALID_JSON'},{status:400});}
  const parsed=BodySchema.safeParse(raw);
  if(!parsed.success)return NextResponse.json({error:'INVALID_BODY'},{status:400});
  try{
    const platform=parsed.data.platform||'web';
    const result=await loginWithVerifiedPhone({token:parsed.data.signupToken,platform});
    if(platform==='mobile')return NextResponse.json({uid:result.uid,role:result.role,customToken:result.customToken});
    const cookie=buildCookieAttributes();
    const response=NextResponse.json({uid:result.uid,role:result.role});
    response.cookies.set({...cookie.options,name:SESSION_COOKIE,value:result.sessionCookie||''});
    return response;
  }catch(error){
    if(error instanceof OtpFlowError)return NextResponse.json({error:error.code,message:error.message},{status:error.status});
    console.error('[/api/auth/otp/login]',error instanceof Error?error.message:'unknown');
    return NextResponse.json({error:'OTP_LOGIN_FAILED'},{status:503});
  }
}
