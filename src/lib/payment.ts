/**
 * @fileOverview Universal Payment Initiation Bridge.
 * Delegates payment collection to the EataLyft MeSomb microservice.
 * Microservice: https://mesomb.eatalyft.cm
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
 * Dispatches a payment initiation request to the internal Next.js Route Handler,
 * which in turn forwards it to the MeSomb microservice at https://mesomb.eatalyft.cm.
 */
export async function initiateRailwayPayment(data: PaymentInitiationData) {
  try {
    console.log(`[EataPay Bridge] Routing ${data.serviceType} settlement: ${data.amount} XAF via ${data.service}`);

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
