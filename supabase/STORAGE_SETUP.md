# EataLyft — Supabase Storage Setup Guide

## Project

| Item | Value |
|------|-------|
| Supabase Project | `mwrqparialiqdfgxiave` |
| Dashboard URL | https://supabase.com/dashboard/project/mwrqparialiqdfgxiave |
| Storage URL | https://mwrqparialiqdfgxiave.supabase.co/storage/v1 |

---

## Step 1 — Add the missing secret

The app needs one secret that is not yet set:

```
SUPABASE_SERVICE_ROLE_KEY
```

**Where to find it:**
1. Open https://supabase.com/dashboard/project/mwrqparialiqdfgxiave/settings/api
2. Scroll to **Project API keys**
3. Copy the **`service_role`** key (click the eye icon to reveal it)

**Where to add it in Replit:**
1. Open the **Secrets** tab (lock icon in the left sidebar)
2. Click **+ New secret**
3. Key: `SUPABASE_SERVICE_ROLE_KEY`
4. Value: paste the service_role key
5. Click **Save**

> The `NEXT_PUBLIC_SUPABASE_URL` is already set — do not change it.

---

## Step 2 — Create storage buckets

### Option A — Run the setup script (recommended)

After adding the secret above, run this in the Replit shell:

```bash
node scripts/setup-supabase-storage.js
```

This will:
- Create all 5 buckets with correct public/private settings
- Set file size limits and allowed MIME types
- Smoke-test an upload/delete to every bucket
- Print a checklist of all env vars

### Option B — Run the SQL directly in Supabase

1. Open https://supabase.com/dashboard/project/mwrqparialiqdfgxiave/sql/new
2. Paste the entire contents of `supabase/create-buckets.sql`
3. Click **Run**

---

## Step 3 — Run the full schema (first time only)

1. Open https://supabase.com/dashboard/project/mwrqparialiqdfgxiave/sql/new
2. Paste the entire contents of `supabase/schema.sql`
3. Click **Run**

This creates all tables (`system_assets`, `user_documents`, `payments`, `rides`, `bus_tickets`, `hotels`, etc.)

---

## Bucket reference

| Bucket | Public | Max size | Allowed types | Used for |
|--------|--------|----------|---------------|----------|
| `avatars` | ✅ Yes | 5 MB | JPEG, PNG, WEBP, GIF | Profile photos — all roles |
| `documents` | 🔒 No | 10 MB | JPEG, PNG, WEBP, PDF | KYC: IDs, licences, certs |
| `media` | ✅ Yes | 10 MB | JPEG, PNG, WEBP, GIF | Hotels, food, blog, banners |
| `agency-docs` | 🔒 No | 10 MB | JPEG, PNG, WEBP, PDF | Agency verification docs |
| `chat` | 🔒 No | 20 MB | Images, audio, PDF, video | Chat attachments & voice notes |

---

## Folder → bucket mapping (code reference)

```
users/         →  avatars      (public)
drivers/       →  documents    (private)
agents/        →  documents    (private)
handyman/      →  documents    (private)
nannies/       →  documents    (private)
sub_agents/    →  documents    (private)
agencies/      →  agency-docs  (private)
vendors/       →  media        (public)
hotels/        →  media        (public)
menu/          →  media        (public)
blog/          →  media        (public)
partners/      →  media        (public)
travel/        →  media        (public)
system/        →  media        (public)
temp/          →  media        (public)
chat/          →  chat         (private)
```

---

## How uploads work (end-to-end)

```
Browser                    Next.js API             Supabase Storage
  │                             │                        │
  │── POST /api/s3/upload-url ─▶│                        │
  │   { fileName, fileType,     │── createSignedUpload ─▶│
  │     folder, docType }       │   Url(bucket, path)    │
  │                             │◀─ { signedUrl, token } ─│
  │◀── { signedUrl, objectKey, ─│                        │
  │      publicUrl, assetId }   │                        │
  │                             │                        │
  │── PUT {signedUrl} ─────────────────────────────────▶│
  │   (file bytes, no server    │                        │
  │    proxy — direct upload)   │                        │
  │                             │                        │
  │  [display publicUrl         │                        │
  │   or call /api/s3/presign   │                        │
  │   for private signed URL]   │                        │
```

---

## Vercel deployment env vars

Add these in **Vercel Dashboard → Project → Settings → Environment Variables**:

| Variable | Value source |
|----------|-------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Settings → API → Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Settings → API → service_role key |

---

## S3-compatible access (optional — for external tools like Cyberduck/rclone)

Supabase Storage exposes an S3-compatible API at:

```
Endpoint:         https://mwrqparialiqdfgxiave.supabase.co/storage/v1/s3
Region:           ap-southeast-1   (use any valid AWS region string)
Access Key ID:    <your Supabase project ref>
Secret Key:       <get from Dashboard → Storage → S3 Access Keys → Generate>
```

**To get S3 credentials:**
1. Open https://supabase.com/dashboard/project/mwrqparialiqdfgxiave/storage/buckets
2. Click **S3 Connection** at the top right
3. Click **Generate credentials**
4. Copy the Access Key ID and Secret

> The app itself does NOT use S3-compatible mode — it uses the native Supabase SDK via the service-role key. S3 credentials are only needed for external tools.
