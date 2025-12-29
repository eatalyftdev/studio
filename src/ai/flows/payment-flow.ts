
'use server';
/**
 * @fileOverview A flow to handle MeSomb payment requests.
 *
 * - processPayment - A function that initiates a mobile money payment.
 * - PaymentInput - The input type for the processPayment function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { getDb } from '@/ai/firebase';
import * as admin from 'firebase-admin';
import { createHmac } from 'crypto';

// Define the input schema for the payment flow
const PaymentInputSchema = z.object({
  userId: z.string().describe("The user's unique ID making the request."),
  payer: z.string().describe('The phone number of the person paying.'),
  amount: z.number().describe('The amount to be paid.'),
  service: z.enum(['MTN', 'ORANGE']).describe('The mobile money service to use.'),
});
export type PaymentInput = z.infer<typeof PaymentInputSchema>;

// Define the output schema
const PaymentOutputSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  transactionId: z.string().optional(),
  status: z.string().optional(),
  error: z.string().optional(),
});

// Exported function that clients will call
export async function processPayment(input: PaymentInput): Promise<z.infer<typeof PaymentOutputSchema>> {
  return processPaymentFlow(input);
}

// The main Genkit flow
const processPaymentFlow = ai.defineFlow(
  {
    name: 'processPaymentFlow',
    inputSchema: PaymentInputSchema,
    outputSchema: PaymentOutputSchema,
  },
  async ({ userId, payer, amount, service }) => {
    const db = getDb();

    // 1. Fetch MeSomb credentials from Firestore
    let mesombConfig;
    try {
      const settingsDoc = await db.collection('system/settings/payments').doc('mesomb').get();
      if (!settingsDoc.exists) {
        throw new Error('MeSomb settings are not configured in the admin panel.');
      }
      mesombConfig = settingsDoc.data();
      if (!mesombConfig?.applicationKey || !mesombConfig.accessKey || !mesombConfig.secretKey) {
        throw new Error('MeSomb API keys are incomplete.');
      }
    } catch (error: any) {
      console.error('Failed to fetch MeSomb config:', error);
      return { success: false, error: error.message };
    }

    const { applicationKey, accessKey, secretKey } = mesombConfig;

    // 2. Prepare the MeSomb API request
    const url = 'https://mesomb.hachther.com/api/v1.0/payment/request/';
    const date = new Date().toUTCString();
    const nonce = Math.random().toString(36).substring(2, 15);
    const trxID = `EHLT${Date.now()}${userId.substring(0, 4)}`;

    const body = {
      payer,
      amount,
      service,
      country: 'CM',
      currency: 'XAF',
      fees: true, // Let MeSomb handle fees
      trxID,
      message: `Eatalyft Wallet Top-Up of ₣${amount}`
    };
    const bodyString = JSON.stringify(body);
    const contentLength = Buffer.byteLength(bodyString, 'utf8');
    const contentType = 'application/json';


    // 3. Create the HMAC-SHA1 signature
    const method = 'POST';
    const parsedUrl = new URL(url);
    const toSign = [
        method,
        parsedUrl.hostname,
        parsedUrl.pathname,
        date,
        nonce,
        contentType,
        contentLength,
        bodyString
    ].join('\n');

    const signature = createHmac('sha1', secretKey)
      .update(toSign)
      .digest('base64');

    // 4. Make the API call to MeSomb
    try {
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': contentType,
          'Content-Length': String(contentLength),
          'x-mesomb-date': date,
          'x-mesomb-nonce': nonce,
          'x-mesomb-application': applicationKey,
          'Authorization': `MeSomb ${accessKey}:${signature}`,
        },
        body: bodyString,
      });

      const responseText = await response.text();
      let result: any;

      try {
        result = JSON.parse(responseText);
      } catch (e) {
        console.error('MeSomb returned non-JSON response:', responseText);
        throw new Error('Payment gateway returned an invalid response. Please try again later.');
      }

      if (!response.ok) {
        throw new Error(result.detail || `MeSomb API returned status ${response.status}`);
      }
      
      if (result.success) {
         // Create a transaction record in the global transactions collection
         const transactionData = {
            id: trxID,
            userId,
            amount,
            type: 'credit',
            status: result.status, // e.g., PENDING
            details: `Top-up from ${service} - ${payer}`,
            serviceType: 'Wallet Top-Up',
            transactionDate: admin.firestore.FieldValue.serverTimestamp(),
            mesombTrxId: result.transaction_id,
        };
        db.collection('transactions').doc(trxID).set(transactionData);

        return {
          success: true,
          message: result.message,
          transactionId: trxID,
          status: result.status,
        };
      } else {
        throw new Error(result.detail || 'Payment request failed at MeSomb.');
      }

    } catch (error: any) {
      console.error('MeSomb API call failed:', error);
      return { success: false, error: error.message };
    }
  }
);
