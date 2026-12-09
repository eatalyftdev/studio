import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { processOutboxBatch } from '@/lib/jobs/outbox';

export const runtime='nodejs';
export const dynamic='force-dynamic';

function authorized(request:NextRequest) {
  const secret=process.env.CRON_SECRET;
  const supplied=request.headers.get('authorization')?.replace(/^Bearer\s+/i,'') ||
    request.headers.get('x-cron-secret') || '';
  if(!secret || !supplied || secret.length!==supplied.length)return false;
  return timingSafeEqual(Buffer.from(secret),Buffer.from(supplied));
}

export async function POST(request:NextRequest) {
  if(!authorized(request))return NextResponse.json({error:'UNAUTHORIZED'},{status:401});
  try{
    const result=await processOutboxBatch(25);
    return NextResponse.json({success:true,...result});
  }catch(error){
    console.error('[cron/outbox]',error);
    return NextResponse.json({error:'OUTBOX_PROCESSING_FAILED'},{status:503});
  }
}
