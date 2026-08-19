# EataLyft Environment Variables

## Policy

EataLyft uses **one canonical name for each logical configuration value**. Server-only credentials must not use a browser-public prefix. In Next.js, `NEXT_PUBLIC_` is reserved for values that are intentionally embedded in browser bundles, such as Firebase browser configuration, Google Maps browser configuration, and the Supabase anonymous browser client configuration.

The machine-readable draft schema is `.env.schema.json`. The audit inventory and unresolved decisions are stored in `.env-audit/`. Values are never committed to the repository, and the audit artifacts record names and references only.

## Supabase

Server-side code uses `SUPABASE_URL`, `SUPABASE_ANON_KEY` where a server-side anonymous client is explicitly required, and `SUPABASE_SERVICE_ROLE_KEY` for administrative operations. Browser code uses the intentional public aliases `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`; these must contain the same logical URL and anonymous key as the server-side values when both contexts are configured. `SUPABASE_SERVICE_ROLE_KEY` must never be imported by client components or assigned to a `NEXT_PUBLIC_` variable.

`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are not separate credentials. The publishable-key name is deprecated in this repository; use `NEXT_PUBLIC_SUPABASE_ANON_KEY` for browser code and `SUPABASE_ANON_KEY` for server configuration.

## Firebase

Server-side Firebase Admin code uses `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY`, or the single `FIREBASE_SERVICE_ACCOUNT_KEY`. Browser Firebase initialization uses the `NEXT_PUBLIC_FIREBASE_*` variables because those values are intentionally public Firebase application configuration. The legacy `FB_*` names are deprecated and must not be used for new deployments.

## Payments

The EataPay/MeSomb gateway URL is `MESOMB_MICROSERVICE_URL`. `PAYMENT_SERVICE_URL` is deprecated and must not be used as a competing alias. Payment credentials remain server-only: `MESOMB_APPLICATION_KEY`, `MESOMB_ACCESS_KEY`, `MESOMB_SECRET_KEY`, `MESOMB_SERVICE_KEY`, and `MESOMB_WEBHOOK_SECRET`.

## Validation

Use the following commands before a deployment:

```bash
node scripts/validate-env.js --file .env.local
npm run typecheck
npm run lint
npm run build
```

The validator checks required schema entries, deprecated aliases, and public-prefix misuse. It reports names and reasons only; it never prints secret values.

## Environment management

Local values belong in `.env.local`, which must remain ignored by Git. Deployment values belong in the deployment platform’s encrypted environment-variable store. `.env.example` contains safe placeholders only. When a variable is renamed, update the schema, source references, deployment configuration, documentation, and any existing deployment environments together.
