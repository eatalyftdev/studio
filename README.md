   
# EataLyft Horizon 
a
One App, Infinite Moves. Cameroon's premier integrated smart mobility ecosystem.


## Staff Login URLs


All operator accounts are created by the super-admin via the Admin Panel. There are no public signup pages for staff roles.

| Role | Login URL | Notes |
|---|---|---|
| Super Admin / Admin | `/admin/login` | Admin Panel — full access |
| Dispatcher | `/login/dispatch` | Dispatch Hub — fleet & mission oversight |
| Accountant | `/login` → Ledger | Use the main login; redirects to `/ledger/dashboard` |
| Vendor | `/vendor/login` | Vendor Portal — menu & order management |
| Travel Agency | `/signup/agency/login` | Agency Panel — trips, fleet, sub-agents |
| Creators / Influencers | `/creators/login` | Creators Hub — promo codes & earnings |
| Driver | `/login` | Customer app / web — redirects to driver dashboard |
| Agent | `/login` | Customer app / web — redirects to agent dashboard |

> **How to create staff accounts:** Log in as Super Admin, go to **Admin → Management** and use the relevant section (Dispatchers, Accountants, Vendors, etc.). Accounts are provisioned via Firebase Admin SDK and cannot be self-registered.


## Payment Integration Manifest 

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
- Wait for Firestore status updates written by the microservice webhook handler. 
