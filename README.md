# EataLyft Horizon

One App, Infinite Moves. Cameroon's premier integrated smart mobility ecosystem.

## Payment Integration Manifest

The ecosystem uses a self-contained MeSomb integration. To ensure financial finality and real-time synchronization, you must configure the following webhook in your MeSomb Dashboard:

**Webhook URL:** `https://eatalyft.cm/api/webhook/mesomb`

### Logic Nodes:
- **Direct Settle:** Processes USSD prompts natively via Vercel Edge/Serverless functions.
- **Atomic Sync:** Credits wallets and activates missions only upon verified `SUCCESS` status from the webhook authority.
- **Audit Ledger:** Records all attempts (Pending, Success, Failed) for administrative transparency in the Global Ledger.

## Tech Stack
- NextJS 15 (App Router)
- Firebase (Auth, Firestore, RTDB)
- MeSomb SDK (@hachther/mesomb)
- Genkit (AI Coordination)
- Tailwind CSS & ShadCN UI
