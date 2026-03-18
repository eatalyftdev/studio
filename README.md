I 
# EataLyft Horizon

One App, Infinite Moves. Cameroon's premier integrated smart mobility ecosystem.

## Payment Integration Manifest (Vercel Native)

The ecosystem uses a self-contained MeSomb protocol. To ensure financial finality and real-time synchronization, you must configure the following webhook in your MeSomb Dashboard:

**Webhook URL:** Use your payment microservice (Render/Railway/AWS). Example: `https://<your-microservice>/webhooks/mesomb`

### Logic Nodes:
- **Direct Settle:** Processes USSD prompts via the dedicated payment microservice using the MeSomb SDK.
- **2% Revenue Node:** Automatically calculates and deducts platform fees during initiation.
- **Atomic Sync:** Credits wallets and activates missions only upon verified `SUCCESS` status from the webhook authority (handled by the microservice).
- **Audit Ledger:** Records all attempts (Pending, Success, Failed) for administrative transparency in the Global Ledger.

## Tech Stack
- NextJS 15 (App Router)
- Firebase (Auth, Firestore, RTDB)
- MeSomb SDK (@hachther/mesomb)
- Genkit (AI Coordination)
- Tailwind CSS & ShadCN UI

## Payment microservice configuration

Set these environment variables on the Next.js app (Vercel/Firebase App Hosting/etc.):

- `MESOMB_PAYMENT_MICROSERVICE_URL`: Base URL of the payment microservice (Render/Railway/AWS). Example: `https://mesomb-payments.onrender.com`
- `MESOMB_PAYMENT_MICROSERVICE_TOKEN` (optional): Bearer token used by the app when calling the microservice.

The Next.js app will:

- Create/update `payment_requests/{paymentRequestId}` and `transactions/{paymentRequestId}` (including the 2% protocol fee)
- Call `POST {MESOMB_PAYMENT_MICROSERVICE_URL}/api/payments/collect` to trigger the USSD prompt
- Wait for Firestore status updates written by the microservice webhook handler
- n
