/**
 * @fileOverview Universal Payment Initiation Bridge.
 * Orchestrates secure handshakes for the EataLyft ecosystem.
 * Points to the internal Next.js API nodes for serverless direct MeSomb integration.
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
 * Dispatches a payment initiation request to the internal Next.js Route Handler.
 * This triggers the MeSomb SDK collect protocol server-side.
 */
export async function initiateRailwayPayment(data: PaymentInitiationData) {
  try {
    console.log(`[EataPay Bridge] Syncing ${data.serviceType} settlement: ${data.amount} XAF via ${data.service}`);
    
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || `http://localhost:${process.env.PORT || 5000}`;
    const response = await fetch(`${baseUrl}/api/payments/initiate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        paymentRequestId: data.paymentRequestId,
        phoneNumber: data.phoneNumber,
        service: data.service,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error || "Gateway handshake rejected.");
    }

    return { success: true, data: result };
  } catch (error: any) {
    console.error("[EataPay Bridge] Fatal Error:", error.message);
    throw error;
  }
}
