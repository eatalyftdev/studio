/**
 * @fileOverview Production Payment Gateway Bridge.
 * Interfaces with the Railway microservice to handle MeSomb handshakes.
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
 * This offloads the MeSomb handshake from Vercel to a persistent Node.js environment.
 */
export async function initiateRailwayPayment(data: PaymentInitiationData) {
  const apiBase = process.env.NEXT_PUBLIC_PAYMENT_API || 'https://mesomb-eatalyft-production.up.railway.app';
  
  try {
    const response = await fetch(`${apiBase}/pay`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        paymentRequestId: data.paymentRequestId,
        userId: data.userId,
        amount: data.amount,
        phone: data.phoneNumber,
        service: data.service,
        serviceType: data.serviceType,
        missionId: data.missionId,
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
