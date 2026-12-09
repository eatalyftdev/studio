'use server';
/**
 * Wallet settlement protocol.
 * Financial balances, payment links and ledger entries are authoritative in MariaDB.
 * Firestore is temporarily retained only for service mission status/realtime documents.
 */
import { getDb } from '@/ai/firebase';
import { Timestamp } from 'firebase-admin/firestore';
import { recordLedgerTransaction } from '@/lib/payments/ledger';
import { postBusTicketSettlement } from '@/lib/payments/mariadb-ledger';

const BUS_PLATFORM_FEE_MINOR = 20000; // 200 XAF per ticket

function toMinor(amount:number,label:string):number {
  if(!Number.isFinite(amount)||amount<=0)throw new Error(`INVALID_${label.toUpperCase()}`);
  const value=Math.round(amount*100);
  if(!Number.isSafeInteger(value)||value<=0)throw new Error(`INVALID_${label.toUpperCase()}`);
  return value;
}

const missionCollection:Record<string,string>={
  Ride:'rides',Parcel:'parcels',Food:'food_orders',Bus:'bus',
  Handyman:'handyman_jobs',Nanny:'nanny_jobs',
};
const missionStatus:Record<string,string>={
  Ride:'searching',Parcel:'requested',Food:'pending',Bus:'booked',
  Handyman:'requested',Nanny:'requested',
};
const vertical:Record<string,string>={
  Ride:'rides',Parcel:'parcels',Food:'food',Bus:'bus',
  Handyman:'handyman',Nanny:'nanny',
};

export async function processWalletPayment({
  userId,amount,serviceType,missionMetadata,promoDetails,taxAmount=0,
  agencyId,busData,
}:{
  userId:string;amount:number;serviceType:string;
  missionMetadata:{type:string;id:string};
  promoDetails?:{id:string;discount:number};
  taxAmount?:number;agencyId?:string;
  busData?:{tripId:string;fareAmount:number;stationId?:string;stationName?:string};
}) {
  try {
    if(promoDetails)throw new Error('PROMO_MIGRATION_REQUIRED');
    const amountMinor=toMinor(amount,'payment_amount');
    const serviceVertical=vertical[missionMetadata.type]||'other';
    let ledgerTransactionId:string;

    if(serviceType==='Bus' || missionMetadata.type==='Bus') {
      if(!agencyId||!busData)throw new Error('BUS_SETTLEMENT_DETAILS_REQUIRED');
      const ticketFareMinor=toMinor(busData.fareAmount,'bus_ticket_fare');
      const totalPaidMinor=ticketFareMinor+BUS_PLATFORM_FEE_MINOR;
      if(amountMinor!==totalPaidMinor)throw new Error('BUS_TOTAL_MUST_EQUAL_TICKET_FARE_PLUS_200_XAF_FEE');
      const settlement=await postBusTicketSettlement({
        ticketId:missionMetadata.id,passengerUid:userId,agencyUid:agencyId,
        tripId:busData.tripId,ticketFareMinor,platformFeeMinor:BUS_PLATFORM_FEE_MINOR,
        idempotencyKey:`bus-ticket-payment:${missionMetadata.id}`,
      });
      ledgerTransactionId=settlement.transactionId;
    } else {
      const payment=await recordLedgerTransaction({
        walletId:userId,transaction_type:'debit',amount_minor:amountMinor,
        before_balance_minor:0,after_balance_minor:0,currency:'XAF',
        reference:`EL-SERVICE-${missionMetadata.id}`,
        paymentIntentId:`service-payment:${missionMetadata.type}:${missionMetadata.id}`,
        metadata:{service:serviceVertical,missionType:missionMetadata.type,missionId:missionMetadata.id,
          taxAmountMinor:Math.max(0,Math.round(taxAmount*100)),source:'wallet-payment-flow'},
        servicePayment:{
          uid:userId,missionType:missionMetadata.type,missionId:missionMetadata.id,
          serviceVertical,amountMinor,idempotencyKey:`service-payment:${missionMetadata.type}:${missionMetadata.id}`,
          metadata:{serviceType, taxAmountMinor:Math.max(0,Math.round(taxAmount*100))},
        },
        outboxEvent:{
          eventKey:`service-payment-completed:${missionMetadata.type}:${missionMetadata.id}`,
          eventType:'service.payment.completed',aggregateId:missionMetadata.id,
          payload:{userId,missionType:missionMetadata.type,missionId:missionMetadata.id,
            serviceVertical,amountMinor},
        },
      });
      ledgerTransactionId=payment.id;
    }

    // Service document update is deliberately outside the financial transaction.
    // The durable MariaDB outbox/payment link makes a failed projection repairable.
    const db=getDb();
    const collection=missionCollection[missionMetadata.type]||'missions';
    await db.collection(collection).doc(missionMetadata.id).set({
      status:missionStatus[missionMetadata.type]||'active',
      paymentStatus:'paid',
      paymentLedgerTransactionId:ledgerTransactionId,
      updatedAt:Timestamp.now(),
      taxAmount,
    },{merge:true});
    return {success:true,ledgerTransactionId};
  } catch(error) {
    const message=error instanceof Error?error.message:'WALLET_PAYMENT_FAILED';
    console.error('[Wallet Payment Protocol Failure]',message);
    return {success:false,error:message};
  }
}

export async function cancelMissionAndRefund({
  missionId,missionType,reason='Administrative/User Cancellation',
}:{
  missionId:string;missionType:'Ride'|'Parcel'|'Food';reason?:string;
}) {
  try {
    const db=getDb();
    const collection=missionCollection[missionType];
    const missionRef=db.collection(collection).doc(missionId);
    const missionSnap=await missionRef.get();
    if(!missionSnap.exists)throw new Error('MISSION_NOT_FOUND');
    const missionData=missionSnap.data()!;
    if(missionData.status==='cancelled')return {success:true,message:'Already terminated.'};

    const agentId=missionData.agentId||missionData.driverId;
    if(agentId) {
      const agentRef=db.collection(missionType==='Ride'?'drivers':'agents').doc(agentId);
      await agentRef.set({availability:'available',currentJobId:null,updatedAt:Timestamp.now()},{merge:true});
    }

    let refundTransactionId:string|null=null;
    if(missionData.paymentStatus==='paid') {
      const amount=Number(missionData.fare||missionData.price||missionData.totalAmount||0);
      const userId=missionData.userId;
      if(amount>0&&userId) {
        const amountMinor=toMinor(amount,'refund_amount');
        const refund=await recordLedgerTransaction({
          walletId:userId,transaction_type:'credit',amount_minor:amountMinor,
          before_balance_minor:0,after_balance_minor:0,currency:'XAF',
          reference:`EL-REFUND-${missionId}`,
          paymentIntentId:`mission-refund:${missionType}:${missionId}`,
          metadata:{service:vertical[missionType],missionType,missionId,reason,refund:true},
          servicePaymentUpdate:{missionType,missionId,status:'refunded'},
          outboxEvent:{
            eventKey:`service-payment-refunded:${missionType}:${missionId}`,
            eventType:'service.payment.refunded',aggregateId:missionId,
            payload:{userId,missionType,missionId,amountMinor,reason},
          },
        });
        refundTransactionId=refund.id;
      }
    }
    await missionRef.set({
      status:'cancelled',agentId:null,driverId:null,cancelledAt:Timestamp.now(),
      cancellationReason:reason,
      ...(refundTransactionId?{refundLedgerTransactionId:refundTransactionId}:{}),
    },{merge:true});
    return {success:true,refundTransactionId};
  } catch(error) {
    const message=error instanceof Error?error.message:'MISSION_CANCELLATION_FAILED';
    console.error('[Cancellation Protocol Failure]',message);
    return {success:false,error:message};
  }
}
