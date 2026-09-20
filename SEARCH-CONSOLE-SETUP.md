# Google Search Console Setup — EataLyft

Goal: verify ownership of `eatalyft.cm`, confirm indexing, monitor Core Web Vitals, and catch indexation/rich-result issues.

## 1. Domain verification (recommended)

1. Go to <https://search.google.com/search-console> → **Add property → Domain** → enter `eatalyft.cm`.
2. Choose **DNS record** verification (`TXT` record at root). Recommended over HTML-tag verification so the token never ships to the CDN.
3. Paste the TXT record at your DNS provider (e.g. Cloudflare), wait for propagation, click **Verify**.

> The codebase also supports HTML-tag verification via env:
> `src/app/layout.tsx` emits `verification.google` = `process.env.GOOGLE_SITE_VERIFICATION`.
> If you prefer the HTML-tag method, set `GOOGLE_SITE_VERIFICATION="<token>"` in the deploy environment and redeploy.

## 2. Submit the sitemap

- `https://eatalyft.cm/sitemap.xml` is generated dynamically (`src/app/sitemap.ts`) and served with `Cache-Control: public, max-age=86400`.
- In Search Console → **Sitemaps** → submit `sitemap.xml`.
- Expect ~45 static URLs + up to 200 blog posts.

## 3. Configure expected indexation

- Property → **Settings → Not indexed** / **Indexing → Pages**: review that:
  - Indexed: home, `*: /ride /food /parcel /bus /handyman /nanny /travel /hotels /payments /gift-cards /esim /games /realty /about /gallery /status /offers /services/* /blog /faq /contact /terms /privacy /cookie-policy /track /launch`
  - Not indexed (crawl only): `/user/*`, `/login*, /signup*, /forgot-password`, `/verify-email`, role panels, dashboards, `/checkout`, `/cart`, `/wallet`, `/trips/*`, `/track/*`, `/api/*`, `/admin/*`, `/dispatch/*`, `/ledger/*`.

## 4. Enable Search Console Insights (CWV)

- **Enhancements → Core Web Vitals** (needs ~28 days of traffic). Long-term CWV monitoring can also come from the RUM dashboard (Vercel Analytics already installed via `@vercel/analytics`).

## 5. RFC5948 — hreflang caveat

No `/fr` URLs exist (EN/FR is client-side). Do **not** add hreflang `alternate` tags until real per-language URLs ship. `alternates.languages` currently self-references — Google treats it as non-conflicting.

## 6. Pull verification

```bash
curl -s https://eatalyft.cm/robots.txt        # expect sitemap line
curl -s https://eatalyft.cm/sitemap.xml -o sitemap.xml
node -e "const j=require('fast-xml-parser')..." # optional parse check
curl -sI https://eatalyft.cm | grep -i strict-transport-security
```

## 7. Ownership of second property (naked vs www)

- Add a second property for `www.eatalyft.cm` (TXT verification) — the www→apex 301 keeps it a "redirect" property confirming canonical host.

## 8. Backlink/Discussion tracking

Create and share the Search Console "Links" report (external links) monthly → feeds BACKLINK-PLAN.md tracking.