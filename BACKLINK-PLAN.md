# EataLyft Backlink Plan

Establishing authoritative backlinks for `eatalyft.cm`. **Never purchase or fabricate links** — Google quality guidelines (December 2024 spam policies) reward earned/local/contextual links. Match `sameAs` in `src/components/StructuredData.tsx` to profiles you actually create.

---

## Phase 0 — Fix the soil first (SERP hygiene)

1. Create and post-verify social profiles so they can be claimed in `sameAs`:
   - Facebook page: `facebook.com/eatalyft`
   - Twitter/X: `twitter.com/eatalyft`
   - Instagram: `instagram.com/eatalyft`
   - LinkedIn company page: `linkedin.com/company/eatalyft`
   - TikTok: `tiktok.com/@eatalyft`
   - YouTube: `youtube.com/@eatalyft`
2. Google Business Profile (local SEO): Bamenda HQ + service areas (Bamenda, Douala, Yaoundé, Buea, Bafoussam).
   - Add links + photos; monthly posts; respond to reviews. The NAP must match StructuredData (Bamenda Commercial Avenue, +237 676 99 87 32).
3. App-stores: PWA-friendly, but creating Play/AppGallery and App Store footprints earns links — priority if apps ship.

## Phase 1 — Local directories (priority: Cameroon)

Submit with consistent NAP:
- Cameroonian business directories: Jobreel, Cameroon Business Directory, BusinessList.cm, GoAfrica, Octopus Finder, Yellow Pages Cameroun equivalents.
- Regional SaaS/lifestyle aggregators (Africa Tech): TechCabal, Techpoint Africa, Disrupt Africa, Africa Business Communities, Innovation Village, Benjamindada.
- Only where the business is genuinely registered; expect editorial review on the tech venues.

## Phase 2 — Digital PR (earned links)

- **Launch narrative**: "EataLyft unifies ride hailing, food delivery, parcels, bus tickets, home services, and mobile-money payments in one Cameroon super-app." Pitch Cameroon & Africa tech press + local radio (CRTV, Radio Buea) → they link the homepage/`/services`.
- **Data-driven assets** (linkable content): "2026 Cameroon transport & mobile money data" blog series using anonymized platform stats; publish on `/blog` + republish guest on partner sites.
- **Partners**: bus agencies, hotels, restaurants, handyman/nanny pros — add "Powered by EataLyft" backlink requirement in partner onboarding contract; provide branded badges (`/public/logos/*.svg`).
- **Payments ecosystem**: get listed on MTN MoMo & Orange Money partner/aggregator directories (EataPay integration) and Mesomb partner pages.

## Phase 3 — Yammer / forum / Q&A (nofollow-tolerant, brand mentions)

- Reddit r/Cameroon, r/Douala, r/Yaounde (100% nofollow — still valuable for discovery), Facebook groups, HN-style Africa tech forums.
- Quora/StackOverflow answers mentioning EataLyft only where genuinely relevant (no spam).

## Phase 4 — Measurement & upkeep

- Track in Search Console → Links report; store outreach in a shared sheet:
  | Date | Venue | Type (dir/PR/partner/community) | URL | Status (pitched/approved/live) | DoFollow |
- 2–4 new quality backlinks/month is a healthy pace for a Cameroon startup.
- Quarterly: re-run `npm run check:links` + check `sameAs` still resolve.

## Never do

- Buying links / PBNs, automated blog comments, article-spun guest posts, fake directories, footer link farms.