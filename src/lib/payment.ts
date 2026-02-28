/**
 * @fileOverview Production Payment Gateway Bridge.
 * Interfaces with the external Railway Node.js microservice to handle MeSomb handshakes.
 * Optimized for persistent USSD sessions and signed SDK requests.
 */

export type PaymentInitiationData = {
  paymentRequestId: string;
  userId: string;
  amount: number;
  phoneNumber: string;
  service: 'MTN' | 'ORANGE';
  serviceType: string;
  missionId: string;
};

/**
 * Dispatches a payment initiation request to the Railway microservice.
 * This offloads the MeSomb handshake from serverless functions to a persistent environment.
 */
export async function initiateRailwayPayment(data: PaymentInitiationData) {
  // Use environment variable with a hardcoded fallback for the current production cluster
  const apiBase = process.env.NEXT_PUBLIC_PAYMENT_API || 'https://mesomb-eatalyft-production.up.railway.app';
  
  try {
    console.log(`[Payment Bridge] Dispatched to Railway Node: ${data.amount} XAF via ${data.service}`);
    
    const response = await fetch(`${apiBase}/api/pay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        phone: data.phoneNumber,
        amount: data.amount,
        service: data.service,
        // The Railway app expects rideId, we pass missionId for universal vertical support
        rideId: data.missionId,
        paymentRequestId: data.paymentRequestId,
        userId: data.userId,
        serviceType: data.serviceType
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || result.error || "Railway gateway handshake rejected.");
    }

    return { success: true, data: result };
  } catch (error: any) {
    console.error("[Payment Bridge] Fatal Error:", error.message);
    throw error;
  }
}
