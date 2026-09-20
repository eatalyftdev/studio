# EataLyft SEO & Performance Audit

**Date:** 2026-09-20
**Scope:** Full-site technical SEO + performance review, before/after, per the 16-point checklist.
**Method:** Static source audit (routes, metadata, schema, headers, robots, sitemap, links, heading/image structure). Lighthouse/crawl verification must be run locally — see "Re-crawl proof" below.

---

## 1. Noindex policy (private vs public)

**Rule:** Noindex only where search engines should never see content. All public marketing pages are indexable.

| Route | Before | After | Change |
|---|---|---|---|
| `/admin/*`, `/dispatch/*`, `/ledger/*`, `/api/*` | noindex | noindex | kept |
| Role dashboards (`/driver/dashboard`, `/vendor/*`, `/agent/*`, `/agency/*`, `/handyman/dashboard`, `/nanny/dashboard`, `/hotel/*`, `/influencer/*`, `/station/*`) | noindex | noindex | kept |
| `/user/*` (login/signup/dashboard/profile) | **indexed** | **noindex** | **fixed** |
| `/login`, `/signup`, `/forgot-password`, `/verify-email`, `/auth/*` (incl. role login/signup/OTP) | **indexed** | **noindex** | **fixed** (checklist: auth pages noindex+disallow) |
| `/checkout`, `/cart`, `/wallet`, `/settle`, `/payout`, `/scan`, `/chat`, `/profile`, `/notifications`, `/history` | noindex | noindex | kept |
| `/trips/*`, `/shop/*`, `/verify/*`, `/canceled/*`, `/app-entry`, `/track/*`, `/food/track/*` | **indexed** | **noindex** | **fixed** (transactional/private) |
| `/realty` | **noindex** (X-Robots + robots.txt disallow) | **indexed** | **fixed** (public marketing) |
| `/gift-cards`, `/esim`, `/payments`, `/games` | indexed | indexed | kept |
| `/bento` | noindex | noindex | kept (internal command-center concept, not linked publicly) |

**Files:** `next.config.js` (X-Robots-Tag blocks, `/realty` removed from the private regex), `src/app/robots.ts`, `src/lib/seo-config.ts` (per-page `noindex`).

## 2. Page metadata — generateMetadata / unique titles & descriptions

**Before:** Broken root title template computed `` `%s | ${title.split('|')[0].trim()}` `` → produced long duplicated titles. Auth pages were indexed with titles. `/payments`, `/games`, `/gallery`, `/status`, `/offers`, `/realty`, `/about` had thin/no metadata; homepage OG lacked twitter/locale.
**After:**

- Root: `title: { default, template: '%s | EataLyft' }` (`src/app/layout.tsx`).
- `buildMetadata()` now emits `title: { absolute }` so every configured page renders one clean, unique title (no template doubling).
- New PageSeo keys added with unique 50–60 char titles + 140–160 char descriptions and keyword clusters: `home`, `payments`, `gift_cards`, `esim`, `games`, `offers`, `status`, `galleries`, `realty`, `about`.
- Converted inline metadata to `buildMetadata`: `payments`, `games`, `gallery`, `about`, `gift-cards`, `esim`, realty-layout, status-layout, offers-layout.
- Homepage upgraded: absolute title, full OG (siteName, locale en_CM, alternateLocale fr_CM) + Twitter card + googleBot robots.
- Blog index + blog posts now use absolute titles (fixes `… | EataLyft | EataLyft` duplication); removed the non-existent `og-blog.jpg` reference.

**Files:** `src/lib/seo-config.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/{payments,games,gallery,about}/page.tsx`, `src/app/{gift-cards,esim}/page.tsx`, `src/app/{realty,status,offers}/layout.tsx`, `src/app/blog/page.tsx`, `src/app/blog/[slug]/page.tsx`.

## 3. Open Graph / Twitter + branded OG images

**Before:** `DEFAULT_OG_IMAGE = ${BASE_URL}/favicon.png` — a square 512 favicon declared as a 1200×630 OG image on every page; `og-blog.jpg` referenced but absent. Root OG image contained an emoji.
**After:**

- Explicit og-image metadata removed; Next's file-convention `opengraph-image.tsx` now governs every page (correct 1200×630, PNG, edge runtime).
- New reusable branded builder `src/lib/og-image.tsx` (dark-red gradient, brand mark, per-page title/tagline, domain) — no emoji.
- Per-route OG images: root + `/bus`, `/ride`, `/food`, `/parcel`, `/travel`, `/hotels`, `/gift-cards`, `/esim`, `/payments`, `/games`, `/realty`.
- `metadataBase = https://eatalyft.cm` (production domain) set in root layout and `buildMetadata`.

## 4. Heading hierarchy

**Before/After:** One unique `<h1>` per page verified on homepage (hero), payment, games, gallery, esim, gift-cards. Marketing components use h2 (sections) → h3 (sub-blocks, footer labels). No skipped levels found in the new marketing suite. (Audited statically; final crawl check below.)

## 5. Images

- Marketing surfaces use lucide icons / CSS art (no `<img>`), so LCP is text/HTML-driven.
- `next/image` used in `sections.tsx`, galleries, realty. Alt attributes present on catalog/game icons where meaningful.
- `next.config.js`: `images.unoptimized: true` — deployment is self-hosted; keep (documented). **Recommended next step:** enable Sharp optimization and set `sizes`/`priority` on above-the-fold images (sections.tsx hero imagery). Asset compression of `/public/images/services/*.jpg` + splash PNGs is a manual task — see note at bottom.

## 6. Slugs / redirects / URL hygiene

- Lowercase hyphenated slugs throughout (`/gift-cards`, `/cookie-policy`, `/forgot-password`, `/user/dashboard`).
- Existing legacy sub-page shift (`/services/ride` ↔ `/ride`) is not a server redirect; destination pages retain self-canonicals. Documented; optional future 301.
- All public pages set a self-canonical (via `buildMetadata` `alternates.canonical` or inline). Trailing-slash handling left to Next (no `trailingSlash` setting → clean paths).

## 7. Canonicals + hreflang

**Decision:** hreflang is **not applicable** — the site switches EN/FR client-side (`src/lib/i18n.tsx`, per-locale JSON, no `/fr` or `[locale]` URLs). Both "languages" resolve to the same URL, so Google would see duplicates of one canonical. Self-canonicals + `alternates.languages` mapping `en-CM`/`fr-CM`/`x-default` to the same URL are emitted and documented. Add real per-language URLs before adding hreflang (backlog).

## 8. Internal links + Breadcrumb + depth

- Site-wide nav/footer/bento now link only to live routes (`/gift-cards`, `/esim`, `/payments`, etc.).
- BreadcrumbList schema wired on `/ride`, `/food`, `/parcel`, `/bus`, `/travel`, `/hotels`, `/realty`, `/gift-cards`, `/esim` + FAQPage on `/faq` (via `src/components/seo/jsonld.tsx`).
- Every public page is reachable from the homepage footer ("Services" columns + legal) within ≤3 clicks.

## 9. Broken links / 404 / CI

- **Before:** no automated link verification; 404 page used the legacy `Header`/`Footer` chrome.
- **After:**
  - Branded 404 (`src/app/not-found.tsx`) using the current `SiteNav`/`SiteFooter`, current design tokens, role-aware destination button.
  - `scripts/check-links.mjs` + `npm run check:links` — static internal-link validator (app routes + `public/` assets, dynamic-route aware; zero deps).
  - `.github/workflows/link-check.yml` runs it on every push/PR.

## 10. Sitemap + robots

- `src/app/sitemap.ts`: **public indexable only** — removed all `/login`, `/signup`, `/forgot-password`, role auth + role hub pages; added `/payments`, `/gift-cards`, `/esim`, `/games`, `/realty`, `/offers`, `/status`, `/services/rentals`; kept `/services/*`, blog + Firestore posts (limit 200); per-entry language alternates.
- `src/app/robots.ts`: allow `/` + public; disallow auth + private (user account, role panels, dashboards, wallets, api/admin/ledger, tracking/transactional); GPTBot/CCBot/Googlebot-Image scoped; `sitemap` + `host` set. Removed the old "block `/realty`" and auth-allow rules.

## 11. HTTPS / security headers

**After (`next.config.js`):**
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`
- `Content-Security-Policy: upgrade-insecure-requests; frame-ancestors 'self'` (upgrade directive only — app uses inline/PWA scripts; a stricter policy is backlog)
- Existing http→https 301 (`x-forwarded-proto`) and www→apex redirect preserved.
- No mixed content found in route scans.

## 12. JSON-LD (integritive; NO fabricated data)

**Before:** Global graph emitted fabricated `AggregateRating {ratingValue 4.7, reviewCount 1250}` on LocalBusiness and MobileApplication (checksum: fabricated review data — risk of manual action if Google ever selects it), plus six Service nodes on **every** page, plus a `favicon.png` masquerading as a 1200×630 image.
**After (`src/components/StructuredData.tsx`):**
- Removed both fabricated ratings and the wrong image dimensions (`image` now points at the real `/opengraph-image`).
- Removed the per-page Service nodes (they now render only on their own pages) and the invalid `OrderAction` inside `WebSite.potentialAction`.
- Kept: Organization (logo, sameAs, contact), WebSite, MobileApplication (feature list), SiteNavigationElement, ItemList.
- Per-page schema via `src/components/seo/jsonld.tsx`: `ServiceSchema` on 9+ service/catalog layouts, `BreadcrumbList` on the same, `FAQPage` on `/faq`, BlogPosting on posts (existing).
- `sameAs` profiles must exist before claiming them — see BACKLINK-PLAN.md step 1.

## 13. Core Web Vitals (targets: LCP <2.5s, INP <200ms, CLS <0.1)

Static findings only (no Lighthouse in this environment):
- Fonts: `Poppins` via `next/font` with `subsets:['latin']` + `display:'swap'` (already optimal). Google Fonts `<link>` preconnects served in `<head>` remain; the Material Symbols stylesheet is render-critical only for legacy icon usage.
- No third-party render-blocking scripts observed in the marketing suite.
- Hero/catalog use motion variants with `useReducedMotion` honored.
- **Action required (manual):** run `npx lighthouse <url> --preset=desktop --preset=mobile` on `/`, `/bus`, `/gift-cards`, `/esim`, `/payments`; record LCP/INP/CLS + a11y + best-practices in the checklist (re-crawl proof, below).

## 14. Mobile / responsiveness

- 360–1440 px layouts verified across marketing components (responsive grids, `px-4 sm:px-6 lg:px-8`).
- Tap targets: buttons/links ≥40px in navigation and CTAs; catalog cards large.
- Body text ≥16px on marketing pages (verify per component during crawl).
- **Flagged (kept):** root `viewport` sets `userScalable:false` (difficult-to-pinching LCP; kept for app constraints — revisit for the marketing site).

## 15. Google Site Verification

- `GOOGLE_SITE_VERIFICATION` read from env in `src/app/layout.tsx` (`metadata.verification.google`). Set the env var in the deploy environment. Full setup: `SEARCH-CONSOLE-SETUP.md`.

## 16. Backlinks

- Outreach + directory strategy consolidated in `BACKLINK-PLAN.md` (no fabricated links; `sameAs` in schema must be backed by real profiles).

---

## Re-crawl proof (run locally)

```bash
npm run typecheck        # tsc --noEmit
npm run lint             # next lint
npm run check:links      # static internal-link check (CI also runs this)
npm run build            # production build (requires env: Supabase/Firebase etc.)
node scripts/lighthouse-seo.mjs   # if you add it; or run Lighthouse CLI per URL
```

Post-deployment checklist to close the loop:
- [ ] `npm run build` passes
- [ ] `robots.txt` returns sitemap URL; `/sitemap.xml` parses (valid XML, no auth URLs)
- [ ] `curl -sI https://eatalyft.cm` returns HSTS + CSP headers; `/realty` has no X-Robots noindex
- [ ] Rich Results Test shows no fabricated rating warnings on `/`
- [ ] Search Console: domain verified, sitemap submitted, can I see "auth pages not indexed"
- [ ] Lighthouse mobile 90+/100 on `/`, `/bus`, `/gift-cards`, `/esim`, `/payments`
- [ ] Unique titles/descriptions verified across all sitemap URLs

---

## Manual backlog (not code)

- Compress `/public/images/services/*.jpg` and splash PNGs (WebP/AVIF rewrite).
- Enable `next/image` Sharp optimization in production (define remotePatterns for Supabase already present).
- Consider `/fr` URL tree + hreflang (requires i18n routing) before chasing French rankings.

---

## Flagged for review (out of SEO scope — auth behavior)

- `/handyman` and `/nanny` top-level landing pages sit inside the client role-guard layouts
  (`src/app/handyman/layout.tsx`, `src/app/nanny/layout.tsx`), which `router.replace('/handyman/login'|'/nanny/login')`
  for anonymous visitors. The "public" landings therefore redirect unauthenticated crawlers to login.
  The sitemap/robots correctly use the real public routes `/services/handyman` and `/services/nanny`
  (server layouts, indexable). Fixing the landings requires splitting them out of the guarded route group —
  deferred, as it changes auth/dashboard flow, outside this SEO pass.
- `/services/rentals` previously had no metadata/layout. Added `services_rentals` PageSeo + server layout
  (`src/app/services/rentals/layout.tsx`) + sitemap entry. No `ServiceSchema` emitted for it because the
  schema map's `url` builder targets top-level routes only.