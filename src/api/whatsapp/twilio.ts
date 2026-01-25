'use server';
/**
 * Minimal Twilio WhatsApp sender (server-side).
 * If env vars are empty the function becomes a no-op to avoid runtime failures in environments without keys.
 *
 * Required env (set in your secrets):
 * - TWILIO_ACCOUNT_SID
 * - TWILIO_AUTH_TOKEN
 * - TWILIO_WHATSAPP_FROM (e.g. whatsapp:+1415xxxxxxx)
 */

export async function sendWhatsApp(to: string, body: string): Promise<{ success: boolean; sid?: string; skipped?: boolean }> {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_WHATSAPP_FROM;

  if (!accountSid || !authToken || !from) {
    console.warn('Twilio credentials not set. Skipping WhatsApp message.');
    return { success: false, skipped: true };
  }

  const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
  const encoded = Buffer.from(`${accountSid}:${authToken}`).toString('base64');

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${encoded}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        To: `whatsapp:${to}`,
        From: from,
        Body: body,
      }),
    });

    const responseData: any = await response.json();

    if (!response.ok) {
        console.error('Twilio API error:', responseData.message || 'Unknown error');
        return { success: false };
    }
    
    if (responseData.sid) {
      console.log(`WhatsApp message sent successfully. SID: ${responseData.sid}`);
      return { success: true, sid: responseData.sid };
    } else {
      console.error('Twilio API error: SID not found in successful response.', responseData);
      return { success: false };
    }
  } catch (error: any) {
    console.error('Failed to send WhatsApp message (network/fetch error):', error);
    return { success: false };
  }
}
