
# EataLyft Horizon

One App, Infinite Moves. Cameroon's premier integrated smart mobility ecosystem.

## Payment Integration Manifest (Vercel Native)

The ecosystem uses a self-contained MeSomb protocol. To ensure financial finality and real-time synchronization, you must configure the following webhook in your MeSomb Dashboard:

**Webhook URL:** `https://eatalyft.cm/api/webhook/mesomb`

### Logic Nodes:
- **Direct Settle:** Processes USSD prompts natively via Vercel Edge functions using the MeSomb SDK.
- **2% Revenue Node:** Automatically calculates and deducts platform fees during initiation.
- **Atomic Sync:** Credits wallets and activates missions only upon verified `SUCCESS` status from the webhook authority.
- **Audit Ledger:** Records all attempts (Pending, Success, Failed) for administrative transparency in the Global Ledger.

## Tech Stack
- NextJS 15 (App Router)
- Firebase (Auth, Firestore, RTDB)
- MeSomb SDK (@hachther/mesomb)
- Genkit (AI Coordination)
- Tailwind CSS & ShadCN UI
