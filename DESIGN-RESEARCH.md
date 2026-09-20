# EataLyft Premium Fintech Redesign — Design Research

Scope: visual/UX layer only. No business logic, auth, RBAC, or payment behavior changes.
Stack: Next.js 15 App Router, Tailwind CSS 3.4, shadcn/ui, Framer Motion (v12), lucide-react, next-themes, cmdk.

## 1. Sources shortlist

### 1.1 shadcnspace.com (blocks / components)
- **Hero 32 — "AI SaaS Hero"** — narrowed navbar, animated product dashboard preview, glass cards. → Adapted for our hero's animated phone/balance mockup.
- **Hero 36 / 28** — frosted-glass navbar + animated stat chips. → Adapted into the hero's floating rate/status cards.
- **Pricing 10 — Three-Tiered** — clean three-tier layout with feature checklists. → Adapted as the "Fees" transparency panel (send/free, business, corporate).
- **Marquee (logo cloud)** — continuous infinite scroll of logos. → Adapted as the trust marquee (pause on hover).
- **Testimonial cards** — dual-column social proof. → Adapted as a dual-row marquee of testimonials (a11y-safe: `aria-hidden` on the duplicate row, reduced-motion aware).
- **Stat counters (loaders/numbers)** — animated numbers. → Adapted as the security section's count-up stats.
- Site note: shadcnspace ships mostly "Pro" (paid) blocks; "rebuild/adapt, don't paste" is our license-safe strategy — we reimplement structure and aesthetics with our own tokens/copy.

### 1.2 shadcnblocks.com (page/block structure)
- **Landing Page 18** — sticky mega-menu navbar, crossfading hero, logo strip, bento feature rows, testimonials, stacked pricing, image CTA, contact footer. Used as the *scaffold rhythm* for our homepage (13 sections).
- **Landing Page 11** — numbered 3-step workflow + dark feature band. → Adapted as our "How it works" steps and the security section's dark band.
- **Landing Page 1 / 3** — marquee logo grid + multi-tier pricing. Reference for the trust marquee + fee tiers.
- License: shadcnblocks blocks are MIT/licensed-variant; we adapt structure, never paste verbatim.

### 1.3 21st.dev (components/templates)
- **FinTech Landing Page (@abhinavcdev)** — modern minimal fintech landing. → High-level layout benchmark for the rate calculator + security sections.
- **Dashboard with Collapsible Sidebar (Sonu kumar)** and **Sidebar (@manuarora700)** — expand-on-hover, mobile-responsive, dark-mode sidebar. → Adapted as the dashboard shell's icon-only collapsible sidebar (grouped, tooltips, active indicator).
- **@arunjdass "Dashboard Sidebar"** — premium dual-theme (Charcoal Ink dark / Alabaster light) sidebar shell. → Direct benchmark for the "premium fintech dark default" dashboard shell palette.
- **Features grids (Tailark)** — bento/feature tiles. → Adapted as the services bento grid.
- License: 21st.dev community components are MIT/attribution; we rebuild with our own token system.

### 1.4 Canonical internalize
- `src/components/ui/*` — full shadcn/ui primitives already vendored (button, card, sheet, dialog, dropdown, tabs, tooltip, accordion, skeleton, sidebar, carousel, chart, etc.). Primary building blocks.
- `src/components/shadcn-space/*` — 8 shadcnspace-sourced components already vendored (button-28, switch-03, spinner-09, avatar-04, alert-01/06, animated-text-04). Reuse + restyle via tokens; do not duplicate.

## 2. Fintech & mobility brand benchmarks

| Brand | What we borrow (pattern, not copy) |
| --- | --- |
| **Wise** | Trust-first framing: transparent fees, live rate moment, security reassurance near every CTA. |
| **Revolut** | Massive typography + disciplined neutral palette; dark-as-premium default; pill CTAs; financial confidence through whitespace. |
| **Cash App** | Single bold accent color on near-monochrome surfaces; chatty, confident headline voice. |
| **Chipper Cash** | Cameroon/regional fintech feel: mobile-first, send-money hero, rate + partner marquee. |
| **Flutterwave** | Multi-service "one platform" bento; trust badges + security section with stats. |
| **Moniepoint** | Dashboards-first: wallet balance, quick actions, recent activity, dark shell. |
| **Airalo** | eSIM/gift-card style product cards with 3D-tilt hover + category tabs. |
| **Cardtonic / Raise** | Gift-card marketplace visual language: tilt cards, denominations, buy/sell clarity. |
| **FlixBus** | Tabbed transport search (bus/bus+train), route selling, step-by-step booking. |
| **Busbud** | Bus search widget: origin/destination/date segmented inputs, prominent CTA. |

Homepage 13-section plan (maps inspiration → section):
1. **Navbar** (flubusbus? no — mega-menu from LP18 + Revolut glass) — mega menu (Send Money / Gift Cards / eSIM / Travel / Homes / Games / Deliveries), EN/FR switch, theme toggle, Login + Get Started, mobile drawer.
2. **Hero** (Revolut + Wise) — headline, dual CTA, animated phone mockup (balance card + rate ticker), red gradient mesh glow.
3. **Trust marquee** (LP3 marquee, Chipper) — partners + acceptance logos, pause on hover.
4. **Services bento** (Flutterwave, Tailark) — 6-tile bento grid.
5. **How it works — 3 steps** (LP11 numbered steps).
6. **Rate calculator** (Wise) — live send/receive XAF→currency calculator.
7. **Gift cards** (Cardtonic/Airalo) — 3D-tilt carousel.
8. **Travel search** (FlixBus/Busbud) — tabbed bus/flights widget.
9. **Security** (Wise/Flutterwave) — dark band + animated stat counters.
10. **Testimonials** (LP18) — dual-row marquee.
11. **FAQ** (shadcnspace accordion).
12. **Final CTA** (Flutterwave) — app badges + waiting-list/CTA.
13. **Footer** (LP18 contact footer) — multi-column + newsletter.

## 3. License & provenance notes
- shadcn/ui: MIT. shadcnspace: free/Pro — we reimplement. shadcnblocks: per-block license — we adapt structure. 21st.dev community: MIT/attribution — rebuild with own tokens. No component is pasted unchanged; every one is re-authored against EataLyft's semantic token system (see DESIGN-GUIDE tokens in `src/app/globals.css` / `tailwind.config.ts`).

## 4. Token & motion rules (bound to the build)
- **Semantic only**: no raw hex in components. All colors via `el-*` CSS vars (globals.css) exposed as Tailwind colors (`brand`, `surface`, `ink`, `border-soft`, statuses) in root `tailwind.config.ts`.
  - Note: `src/tailwind.config.ts` is an orphaned duplicate — the ACTIVE config is the root one (`postcss.config.mjs` uses default resolution). Do not edit the orphan.
- **Type**: Poppins via `next/font` as the single typeface (11–48px; headings lh 1.1–1.3, body 1.5–1.7). Tailwind `display`/`body`/`sans` families repointed to `var(--font-poppins)` so the hundreds of existing `font-display`/`font-body` usages across the app pick up Poppins automatically.
- **Theme**: next-themes mounted globally (attribute `class`, default dark = premium feel, system option, no flash). Storage key `theme` stays compatible with `src/lib/user-preferences.ts` + the existing `ThemeSwitch`.
- **Motion**: Framer Motion only; enter ease-out / move ease-in-out / exit ease-in; 100/200/300ms (max 300ms for interactions); marquee/shimmer/count-up; `prefers-reduced-motion` honored (globals.css blanket + `useReducedMotion`).
- **Quality**: full interactive states on every new control (default/hover/active/focus-visible/disabled/loading/error); skeletons not spinners; 44×44px minimum touch; WCAG AA for every text/background pair in both themes; XAF formatted as `1 250 F CFA` style by default; EN/FR via `src/lib/i18n.tsx` (no hardcoded strings in new components).