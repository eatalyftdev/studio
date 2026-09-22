# MOBILE-AUDIT.md — Navigation & mobile compatibility audit (Phase 0)

> Environment note: this environment has **no browser/shell**, so screenshots cannot be
> produced. Every finding below is instead pinned to exact `file:line` evidence read from
> source, cross-checked for breakpoint behavior (Tailwind prefixes + matchMedia). Visual
> confirmation is a **manual step**: `npm run dev` → port 3000, DevTools responsive mode at
> 360/390/414/768/1024/1440/1920px, light+dark, and installed-PWA mode (see QA-RESULTS later).
>
> Audited surfaces: root layout, 3 marketing navbars, customer bottom nav + user-app headers,
> user dashboard shell, PanelShell (11 panels), agent/driver/realtor custom shells, 6 role pill
> navs, per-page station/agency navs, and the orphaned-nav graveyard.

---

## 1. Surface inventory + current breakpoint behavior

### 1.1 Core platform facts (already correct — do not regress)

| Item | Status | Evidence |
|---|---|---|
| `viewport` meta | ✔ `width=device-width, initial-scale=1, viewport-fit=cover` | `src/app/layout.tsx:30-36` (`themeColor` + `interactiveWidget: 'resizes-visual'` set; `maximumScale` not set → pinch-unlock preserved) |
| Safe-area CSS tokens | ✔ `--safe-*` + `.pt-safe/.pb-safe/*` utilities | `src/app/globals.css:9-12, 555-560` |
| `h-100vh→dvh` override | ✔ `.h-screen/.min-h-screen` mapped to dvh; body min-height `100dvh` | `globals.css:596-597, 595, 745` |
| Customer `BottomNav` safe-area | ✔ `pb-[max(env(safe-area-inset-bottom),0.75rem)]`, pill, `lg:hidden` | `src/components/bottom-nav.tsx:29` |

### 1.2 Navbar / header surfaces

| # | Surface | Serves | Breakpoint behavior as written | Hamburger / drawer | Safe-area | Issues |
|---|---|---|---|---|---|---|
| N1 | `src/components/marketing/site-nav.tsx` | `/`, `/gift-cards`, `/esim`, `/signup`, `/listings*`, `/hotels*` | Desktop mega-menu `hidden … lg:flex`; mobile cluster `lg:hidden` | ✔ Sheet drawer `side="right"` `w-[min(380px,92vw)]` | **None (no safe-top)** | notched standalone PWA top can sit under dynamic island |
| N2 | `src/components/marketing/nav.tsx` | `/marketing` microsite | Links `hidden md:flex`, hamburger `md:hidden` | ✔ inline animated dropdown (not Sheet) | **None** | third marketing nav — inconsistent pattern |
| N3 | `src/components/header.tsx` | `/contact` `/terms` `/privacy` `/faq` `/payments` `/cookie-policy` `/services/*` | Desktop `hidden lg:flex`, hamburger `lg:hidden` | ✔ Sheet `side="right"` `w-[300px]` | ✔ `paddingTop: var(--safe-top)` + LR safe vars | 300px drawer is narrower than site-nav's 380px — inconsistent |

**Consequence:** three separate marketing navbars coexist (N1/N2/N3) with different breakpoints
(`lg` vs `md`) and different drawer widths — copy-pasted markup, not one source of truth.

### 1.3 Customer / PWA surface

| # | Surface | Serves | Behavior | Safe-area | Issues |
|---|---|---|---|---|---|
| C1 | `src/components/bottom-nav.tsx` | ~20 user-app routes | floating pill, `lg:hidden`, 5 items, active filled pill | ✔ bottom | exports labels are hardcoded EN — i18n gap; no hide-on-scroll (fixed) |
| C2 | `src/components/profile-sub-header.tsx` | 8 `/profile/*` sub-pages | `sticky top-0 z-40` | ✔ top | — |
| C3 | Inline per-page headers | `/food` `/shop` `/profile` `/parcel` `/ride` `/scan` `/notifications` | `sticky top-0 z-40`, own layout per page | ✔ all pad safe-top | 7 copy-pasted header implementations, not shared |
| C4 | `src/components/dashboard/shell.tsx` (DashboardShell) | `/user/dashboard` + wallet/bus/travel/gift/esim/games/track/notifications/profile/settings | desktop sidebar `hidden lg:flex` collapsible 256/76px; mobile 5-tab bottom bar `lg:hidden` | ✔ bottom inline (lines 457-460) | sidebar collapsible widths fixed → fine; topbar is page-duplicated, not shared |

### 1.4 PanelShell surfaces (admin, agency, station, vendor, shop, dispatch, ledger, hotel, handyman, nanny, creator)

| # | Surface | Behavior (as written) | Safe-area | Issues |
|---|---|---|---|---|
| P1 | `PanelSidebar` | `hidden md:flex`, collapsible 264/76px + tooltips, badges, favorites | `h-dvh` ✔ | — |
| P2 | `PanelShell` desktop | flex column; hamburger `md:hidden` (`PanelShell.tsx:189-198`) | — | — |
| P3 | `PanelShell` mobile drawer | `Sheet` `side="left"` `w-[300px]` wrapping `PanelSidebar alwaysVisible` (`:177-184`) | none on drawer | radix handles ESC/backdrop/focus-trap; **no swipe-to-close, no hamburger→X animation** (static SVG lines `:195-197`) |
| P4 | `PanelShell` mobile tab bar | `fixed inset-x-0 bottom-0 z-40 … md:hidden` grid 2-6, optional raised center action (`:216-247`); content `main pb-24 md:pb-10` | **NONE** (`:219`) | sits under iOS home indicator / Android gesture bar |
| P5 | `PanelTopbar` | `sticky top-0 z-40 h-16`; breadcrumbs, ⌘K, currency, wallet, EN/FR, theme, bell, profile; 44px `size-11` icon buttons ✔ | **none (no safe-top)** | notch/dynamic-island overlap in standalone PWA |
| P6 | `CommandPalette` | cmdk fixed overlay `pt-[14vh]` | n/a | ESC handled by cmdk; no focus-trap regression |

**Cleanliness bug:** `PanelShell.tsx:211` emits a second `id="main-content"` — root
`layout.tsx:222` already has one → duplicate HTML id on every panel page; skip-link target in
`SiteEnhancements.tsx:80` becomes ambiguous.

### 1.5 Per-page role pill navs (agency / station / handyman / nanny / hotel / vendor / ledger / dispatch)

| # | File | Hide rule | Safe-area | Used? | Issues |
|---|---|---|---|---|---|
| R1 | `agency-nav.tsx:35` | `lg:hidden` | none | ✔ all agency pages | **duplicates PanelShell sidebar across md–lg** (sidebar `md:flex` + pill `lg:hidden` → both visible 768–1023) |
| R2 | `station-nav.tsx:21` | `lg:hidden` | none | ✔ all station pages | same md–lg duplication as R1 |
| R3 | `handyman-nav.tsx:71` | `md:hidden` | none | ✔ | — |
| R4 | `nanny-nav.tsx:73` | `md:hidden` | none | ✔ | — |
| R5 | `hotel-nav.tsx:63` | `lg:hidden` **AND** `md:hidden` (broken) | none | **only `hotel/wallet`** | net = hidden ≥md; **hotel dashboard/bookings/rooms/property pages have NO mobile bottom nav at all** |
| R6 | `vendor-nav.tsx:68` | `md:hidden` | none | ✘ orphaned | dead code (PanelShell tabs live) |
| R7 | `ledger-nav.tsx:34` | `lg:hidden` | none | ✘ orphaned | dead code |
| R8 | `dispatch-nav.tsx:35` | `lg:hidden` | none | ✘ orphaned | dead code |

### 1.6 Custom shells (agent / driver / realtor) — outside PanelShell by design

| # | File | Behavior | Safe-area | Issues |
|---|---|---|---|---|
| X1 | `src/app/agent/layout.tsx` | desktop `aside hidden md:flex … h-screen` (`:170`); mobile pill `md:hidden fixed bottom-6` (`:222`); nav hidden on `/agent/delivery/*` | **none anywhere** | `h-screen` not dvh (override exists but this uses raw class via cn — still `h-screen`); no hamburger/drawer; pill floats over content on mission-active screens |
| X2 | `src/app/driver/layout.tsx` | same pattern (`aside :177`, pill `:212`) | none | same as X1 |
| X3 | `src/app/realtor/layout.tsx` | same pattern (aside `:87`, pill `:123`) | none | same as X1 |
| X4 | `PanelSidebar`/`PanelTopbar` in drawer/topbar | per above | partial | see P4/P5 |

---

## 2. Broken / overlapping / unreachable — ranked

### Critical
1. **Hotel is unreachable on mobile** — `hotelPanel.bottomTabs = []` and `HotelNav` is only
   rendered on `/hotel/wallet` (`src/app/hotel/wallet/page.tsx`). On 360px, hotel
   dashboard/bookings/rooms/property have only the drawer hamburger — no persistent bottom
   nav → every other hotel operation needs menu-open drilling. (`hotel-nav.tsx:63` + panel-config).
2. **iOS/Android gesture-bar overlap on every PanelShell tab bar** — `PanelShell.tsx:219`
   `fixed … bottom-0` with no `env(safe-area-inset-bottom)` → vendor, shop, dispatch, ledger,
   creator, admin mobile tabs sit directly under the home indicator / gesture bar, covering
   the active pill + labels. Counter-example already ships in `bottom-nav.tsx:29`.
3. **All role pill navs + all three custom shells ignore safe-area-inset-bottom** — agency,
   station, handyman, nanny, hotel pills and agent/driver/realtor pills are `fixed bottom-6/4`
   with fixed `h-20`; on notch/handset devices the pill bottom is below the safe area, so the
   active item and label get clipped and tap targets shrink.

### High
4. **Tablet double-nav (768–1023px)** — agency (`agency-nav.tsx:35`, `lg:hidden`) and station
   (`station-nav.tsx:21`, `lg:hidden`) pills remain visible after PanelShell's sidebar turns on
   at `md` → both a full sidebar AND a floating bottom pill. Vendor/handyman/nanny avoid this
   via `md:hidden`; hotel-nav is effectively `md:hidden`; the fix must be one consistent rule.
5. **No safe-top on PanelTopbar (`:*-h-16 sticky`), SiteNav (N1), Nav (N2)** — with
   `viewport-fit=cover` + `black-translucent` status bar, first-row content (hamburger,
   breadcrumbs, bell, search) renders under the notch/dynamic island in standalone PWA and
   fullscreen. Only `header.tsx` (N3) and user-app headers pad safe-top.
6. **Duplicate `id="main-content"`** (`PanelShell.tsx:211` + `layout.tsx:222`) — invalid HTML,
   ambiguous skip-to-content target.

### Medium
7. **Hamburger has no open→X animation** — `PanelShell.tsx:191-197` swaps a static SVG;
   marketing drawers (site-nav, header) also swap static `Menu`/`X` icons. Framer Motion is
   already a dependency (v12) — draw the two lines morphing, respecting `useReducedMotion`.
8. **Drawers lack swipe-to-close** (site-nav Sheet, header Sheet, PanelShell Sheet) — radix
   Sheets don't support drag-to-dismiss; required on mobile per spec.
9. **Three marketing navs, three behavior sets** — N1 `lg:flex`, N2 `md:flex`, N3 `lg:flex`;
   drawer widths 380px / (dropdown) / 300px. On 768px N2 renders desktop links that may wrap/
   overflow (nav item count high), and N1 mega links `hidden lg:flex` leave mid-tablet with the
   mobile cluster — behavior inconsistencies across pages.
10. **`h-screen` in agent/driver/realtor layouts** (`:170/:177/:87`) despite global dvh
    override — the override targets Tailwind's `h-screen` utility; these use the literal
    class inside `cn()` so they DO match the override, but URL-bar shrink/expand mid-scroll
    on iOS still causes jump because the aside content is `sticky top-0 h-screen`. Switch to
    `h-dvh`.
11. **No hide-on-scroll / keyboard-awareness for bottom navs** — fixed pill navs (`bottom-nav`,
    PanelShell tabs, agent/driver/realtor pills, agency/station/handyman/nanny/hotel pills)
    don't retreat when the iOS/Android keyboard opens; a focused input near the bottom can sit
    behind them. Content padding (e.g. `pb-24`) protects scroll position, but the pill itself
    still overlaps the focused field on short screens.
12. **Badge-count risk on pills** — PanelShell `counts` currently surface on sidebar items and
    topbar bell; role pills (agency/station/etc.) render **no** badge support → "pending
    orders / unread" counts can't show on the pill, and if added naively will squeeze the
    10px labels at 360px.

### Low / cleanliness
13. **Orphaned nav graveyard** — `vendor-nav`, `ledger-nav`, `dispatch-nav`,
    `portal-mobile-nav`, all `*-sidebar.tsx` (vendor, ledger, dispatch, agency, hotel,
    handyman, nanny, creator), `dashboard/{header,desktop-header,mobile-header}.tsx`,
    `admin/mobile-dashboard.tsx`, plus dormant shadcn sidebar infra. Two competing mobile-nav
    generations make future edits silently resurrect duplicates.
14. **Role pill labels hardcoded English** (agency-nav, station-nav, handyman-nav, nanny-nav,
    hotel-nav, agent/driver/realtor) — i18n gap versus PanelShell's `labelKey`/`tx()`; not a
    functional breakpoint bug but blocks consistent EN/FR parity at every width.
15. **`hotel-nav.tsx:63` double hide classes** (`lg:hidden` + `md:hidden`) — copy-paste signal;
    one rule after unify.

---

## 3. Device-class risk matrix

| Class | Width | Nav surfaces active (today) | Expected problems |
|---|---|---|---|
| iPhone SE (non-notch) | 360px | customer: BottomNav; panels: PanelShell tabs/watch drawer; agent/driver/realtor: pill | panels tab bar fine width-wise but no bottom safe-area; hotel no nav; 360px pill labels wrap (10px, `whitespace-nowrap` on center) |
| iPhone 14/15/16 (notch) | 390–414px | same | **safe-area-bottom missing** on all panel/pill navs; **safe-top missing** on PanelTopbar + marketing navs in standalone mode |
| Android mid-range (gesture nav) | 360–412px | same as iPhone | gesture-bar overlap (same missing inset); `touch-action`/double-tap zoom on pill navs (no `touch-action: manipulation`) |
| iPad (tablet) | 768px | panels: sidebar + pill BOTH (agency/station); marketing N2 desktop links | **double-nav clutter**; 44px targets still OK |
| Desktop | 1024–1440px | panels: sidebar full; marketing: mega nav | — |
| Ultra-wide | 1920px | panels: sidebar + `max-w-7xl` content | content centers, nav fine; mega menu measured OK |

---

## 4. What the Phase 1+ unified nav must fix (acceptance map)

1. One `<NavShell>` per surface (marketing / customer / panel) with config = items, icons,
   permissions, grouping, tableted "More", mobile pill tabs — no per-page pills.
2. Tablet rule (768–1023): **either** sidebar-collapsed+tooltip **or** pill — never both.
3. Safe-area on: every fixed bottom nav (`env(safe-area-inset-bottom)`), every top bar /
   drawer (`env(safe-area-inset-top)`), market-wide rebound to `dvh`.
4. Drawer: animated hamburger→X (Framer, reduced-motion aware), swipe-to-close, scroll-lock
   (radix ok), focus trap (radix ok), ESC (radix ok), safe-top padding.
5. Bottom nav: consistent hide-on-keyboard behavior + scroll-reveal or fixed (one rule);
   badge-count support that never breaks pill layout at 360px.
6. Remove the duplicate `id="main-content"`; unique per surface.
7. Kill/dead-link every orphaned nav component; keep PANELS-AUDIT doc accurate.
8. Hotel gets a real bottom nav (its config-driven tab set), agency/station pills unified
   behind the same rule as all other panels.
9. `touch-action: manipulation` on all pill/nav interactive elements; 44×44px min targets
   (verify every `size-8/9` in agent/driver/realtor pills → ≥44px).
10. All labels go through i18n (`t()` / labelKey), EN/FR parity.

---

## 5. Re-verification after fixes (manual, per phase)

- 360 / 390 / 414 / 768 / 1024 / 1440 / 1920, light + dark, and standalone PWA (iOS + Android):
  no overlap, no cut-off text, no dead menu, hamburger opens/closes every time, pill never
  covered by keyboard or gesture bar, safe areas respected top+bottom, 44px targets, reduced
  motion, VoiceOver/TalkBack landmarks + `aria-expanded` + focus management, desktop keyboard
  nav, Lighthouse mobile (perf/accessibility/best-practices — regression watch).