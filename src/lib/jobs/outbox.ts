import type { RowDataPacket } from 'mysql2/promise';
import { withMysqlTransaction, dbExecute } from '@/lib/db/mysql';
import { getDb } from '@/ai/firebase';

const collections:Record<string,string>={
  Ride:'rides',Parcel:'parcels',Food:'food_orders',Bus:'bus',
  Handyman:'handyman_jobs',Nanny:'nanny_jobs',
};
const statuses:Record<string,string>={
  Ride:'searching',Parcel:'requested',Food:'pending',Bus:'booked',
  Handyman:'requested',Nanny:'requested',
};

type OutboxRow=RowDataPacket & {id:number;event_key:string;event_type:string;aggregate_id:string;payload:unknown;attempts:number};

export async function processOutboxBatch(limit=20) {
  const safeLimit=Math.min(100,Math.max(1,Math.floor(limit)));
  const events=await withMysqlTransaction(async connection=>{
    const [rows]=await connection.query<OutboxRow[]>(
      `SELECT id,event_key,event_type,aggregate_id,payload,attempts
       FROM outbox_events WHERE status IN ('pending','failed')
       ORDER BY id ASC LIMIT ${safeLimit} FOR UPDATE SKIP LOCKED`,
    );
    for(const event of rows){
      await connection.execute(
        "UPDATE outbox_events SET status='processing',attempts=attempts+1,last_error=NULL WHERE id=?",
        [event.id],
      );
    }
    return rows;
  });
  const db=getDb();
  const results: Array<{ id: number; status: 'processed' | 'failed'; error?: string }> = [];
  for(const event of events){
    try{
      const payload=typeof event.payload==='string'?JSON.parse(event.payload):event.payload as Record<string,any>;
      if(event.event_type==='service.payment.completed'){
        const missionType=String(payload.missionType||'');
        const collection=collections[missionType]||'missions';
        await db.collection(collection).doc(String(payload.missionId)).set({
          status:statuses[missionType]||'active',
          paymentStatus:'paid',
          paymentLedgerTransactionId:payload.ledgerTransactionId||null,
          updatedAt:new Date(),
        },{merge:true});
      }else if(event.event_type==='service.payment.refunded'){
        const missionType=String(payload.missionType||'');
        const collection=collections[missionType]||'missions';
        await db.collection(collection).doc(String(payload.missionId)).set({
          status:'cancelled',paymentStatus:'refunded',
          cancellationReason:payload.reason||'Cancellation refund',
          updatedAt:new Date(),
        },{merge:true});
      }else if(event.event_type==='bus.ticket.paid' || event.event_type==='bus.booking.paid'){
        const tickets=Array.isArray(payload.tickets)?payload.tickets:[{
          ticketId:payload.ticketId,ticketFareMinor:payload.ticketFareMinor,
          platformFeeMinor:payload.platformFeeMinor,totalPaidMinor:payload.totalPaidMinor,
        }];
        for(const ticket of tickets){
          await db.collection('bus').doc(String(ticket.ticketId)).set({
            paymentStatus:'paid',bookingStatus:'confirmed',status:'booked',
            ticketFareMinor:ticket.ticketFareMinor,platformFeeMinor:ticket.platformFeeMinor,
            totalPaidMinor:ticket.totalPaidMinor,
            amount:Number(ticket.ticketFareMinor||0)/100,
            bookingFee:Number(ticket.platformFeeMinor||0)/100,
            totalCharge:Number(ticket.totalPaidMinor||0)/100,
            ledgerTransactionId:payload.ledgerTransactionId||null,
            updatedAt:new Date(),
          },{merge:true});
        }
      }else{
        throw new Error(`UNHANDLED_OUTBOX_EVENT: ${event.event_type}`);
      }
      await dbExecute(
        "UPDATE outbox_events SET status='processed',processed_at=UTC_TIMESTAMP(3),last_error=NULL WHERE id=?",
        [event.id],
      );
      results.push({id:event.id,status:'processed'});
    }catch(error){
      const message=error instanceof Error?error.message:'OUTBOX_PROCESSING_FAILED';
      await dbExecute(
        "UPDATE outbox_events SET status='failed',last_error=? WHERE id=?",
        [message.slice(0,4000),event.id],
      );
      results.push({id:event.id,status:'failed',error:message});
    }
  }
  return {claimed:events.length,results};
}
