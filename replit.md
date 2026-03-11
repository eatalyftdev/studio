# Eatalyft – Next.js App on Replit

## Overview
A multi-service platform (food, ride, hotel, parcel, travel, etc.) built with Next.js 15, Firebase, and Google Genkit AI. Migrated from Vercel.

## Tech Stack
- **Framework**: Next.js 15 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS + shadcn/ui (Radix UI)
- **Database/Auth**: Firebase (Firestore + Firebase Auth + Firebase Admin SDK)
- **AI**: Google Genkit + Gemini
- **Storage**: AWS S3 (af-south-1 region)
- **Email**: Mailgun
- **Payments**: MeSomb
- **SMS/WhatsApp**: Twilio
- **Maps**: Google Maps API
- **Package Manager**: npm

## Project Structure
- `src/app/` – Next.js App Router pages and layouts
- `src/components/` – Shared UI components
- `src/lib/` – Utility functions and Firebase config
- `src/context/` – React context providers
- `src/hooks/` – Custom React hooks
- `src/ai/` – Genkit AI flows
- `src/api/` – API utilities
- `src/emails/` – React Email templates

## Running the App
The app runs via the "Start application" workflow:
```
npm run dev   # dev server on port 5000
npm run build # production build
npm run start # production server on port 5000
```

## Required Environment Variables
Set these as secrets in Replit:

### Firebase (Client-side)
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FCM_VAPID_KEY`

### Firebase Admin (Server-side)
- `FIREBASE_PROJECT_ID` / `FB_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL` / `FB_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY` / `FB_PRIVATE_KEY`

### AWS S3
- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_REGION`
- `AWS_S3_BUCKET_NAME`

### Google
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
- `GEMINI_API_KEY`

### Mailgun
- `MAILGUN_API_KEY`
- `MAILGUN_DOMAIN`
- `MAILGUN_FROM_EMAIL`

### MeSomb Payments
- `MESOMB_PAYMENT_MICROSERVICE_TOKEN`
- `MESOMB_PAYMENT_MICROSERVICE_URL`
- `MESOMB_WEBHOOK_SECRET`

### Twilio
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_WHATSAPP_FROM`

## Replit-Specific Changes Made
1. Updated `dev` script: `next dev -p 5000 -H 0.0.0.0`
2. Updated `start` script: `next start -p 5000 -H 0.0.0.0`
3. Removed `--turbo` flag (compatibility)
4. Configured "Start application" workflow on port 5000
