# EataLyft Horizon

One App, Infinite Moves. Cameroon's premier integrated smart mobility ecosystem.

## Payment Integration manifest

To ensure financial finality and real-time synchronization between the MeSomb Gateway and the EataSync ledger, you must configure the following webhook in your MeSomb Dashboard:

**Webhook URL:** `https://mesomb-eatalyft-production.up.railway.app/api/webhook`

### Logic Nodes:
- **Direct Settle:** Processes USSD prompts via the Railway microservice.
- **Atomic Sync:** Credits wallets and activates missions only upon verified `SUCCESS` status from the webhook.
- **Audit Ledger:** Records all attempts (Pending, Success, Failed) for administrative transparency.

## Tech Stack
- NextJS 15 (App Router)
- Firebase (Auth, Firestore, RTDB)
- Genkit (AI Coordination)
- Tailwind CSS & ShadCN UI
- MeSomb Gateway (via Railway Node.js Proxy)
