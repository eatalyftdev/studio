/**
 * @fileOverview Production Payment Gateway Bridge.
 * Interfaces with the centralized Railway Node.js microservice.
 * Orchestrates vertical-specific handshakes for the EataLyft ecosystem.
 */

export type PaymentInitiationData = {
  paymentRequestId: string;
  userId: string;
  amount: number;
  phoneNumber: string;
  service: 'MTN' | 'ORANGE';
  serviceType: string; // Ride, Food, Parcel, Wallet, etc.
  missionId: string;
};

/**
 * Dispatches a payment initiation request to the Railway microservice.
 * Maps the serviceType to the appropriate Railway endpoint.
 * 
 * CRITICAL: The paymentRequestId is passed as the referenceId to ensure
 * the webhook can correctly identify the transaction in Firestore.
 */
export async function initiateRailwayPayment(data: PaymentInitiationData) {
  const apiBase = process.env.NEXT_PUBLIC_PAYMENT_API || 'https://mesomb-eatalyft-production.up.railway.app';
  
  // Normalize vertical path
  const vertical = data.serviceType.toLowerCase();
  let endpoint = '/api/pay/wallet'; // Default
  
  if (vertical.includes('ride')) endpoint = '/api/pay/ride';
  else if (vertical.includes('food')) endpoint = '/api/pay/food';
  else if (vertical.includes('parcel')) endpoint = '/api/pay/parcel';

  try {
    console.log(`[EataPay Bridge] Syncing ${data.serviceType} settlement: ${data.amount} XAF via ${data.service}`);
    
    const response = await fetch(`${apiBase}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        phone: data.phoneNumber,
        amount: data.amount,
        operator: data.service, // Aligned with Railway handlePayment req.body
        userId: data.userId,
        referenceId: data.paymentRequestId, // Used as the MeSomb reference for webhook correlation
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Railway gateway handshake rejected.");
    }

    return { success: true, data: result };
  } catch (error: any) {
    console.error("[EataPay Bridge] Fatal Error:", error.message);
    throw error;
  }
}
