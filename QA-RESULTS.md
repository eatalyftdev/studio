# QA Results — Navigation & Mobile Compatibility Overhaul

Follow-up to `MOBILE-AUDIT.md`. All patches green under `npx tsc --noEmit`
(zero errors) and `next build` completed successfully (exit 0, compile 8.4 min,
396 static pages) before this doc. Run builds with
`NODE_OPTIONS=--max-old-space-size=8192` — default 2 GB heap fails OOM.
No browser/screen access in this environment — item-level fixes are verified by
file:line + typecheck + build; visual/device pass still needs an owner browser
pass per the matrix at the bottom.

Legend: ✅ fixed · 🕐 owner-verify (one manual glance) · ⚠️ decision/known.

---

## 1. Shared primitives — every reviewer should read these first

| Item | Status | Where | Notes |
|---|---|---|---|
| `useIsRtl` (dir-aware sides) | ✅ | `src/components/nav/hooks.ts` | Derived from `<html dir>`; drawer/backdrop sides flip |
| `useLockBodyScroll` | ✅ | `src/components/nav/hooks.ts` | Fixed-body pattern, restores on close |
| `useFocusTrap` | ✅ | `src/components/nav/hooks.ts` | Focus first element, Tab cycle, restore on unmount |
| `useBottomNavVisibility` | ✅ | `src/components/nav/hooks.ts` | visualViewport keyboard + scroll-hide for pills |
| `AnimatedHamburger` | ✅ | `src/components/nav/animated-hamburger.tsx` | Transform/opacity morph; reduced-motion crossfade; `aria-expanded` |
| `MobileNavDrawer` | ✅ | `src/components/nav/mobile-nav-drawer.tsx` | Slide + backdrop, swipe-close, ESC, focus trap, scroll lock, safe-area |
| `BottomPillNav` | ✅ | `src/components/nav/bottom-pill-nav.tsx` | Safe-area, keyboard/scroll hide, raised centerAction, reduced-motion |
| Drawer swipe close (threshold + velocity, directional) | ✅ | `mobile-nav-drawer.tsx` | Drag x offset > 90 or velocity > 500 triggers close, direction-aware |
| CSS tokens (`--safe-top/left/right`, dvh) | ✅ | `src/app/globals.css` | Existing globals referenced everywhere; none redefined locally |

---

## 2. Marketing site

| Item | Status | Where | Notes |
|---|---|---|---|
| Sticky headers clear notch/status bar | ✅ | `site-nav.tsx` (header row), `header.tsx`, `marketing/nav.tsx` | Inline `paddingTop: var(--safe-top)` on the sticky element |
| Radix `Sheet` mobile menu → `MobileNavDrawer` | ✅ | `site-nav.tsx`, `header.tsx` | Integrated a11y incl. swipe; removed Sheet + `Menu` imports |
| Site-nav drawer = left, responsive width | ✅ | `site-nav.tsx` | `side=left`, `w-[min(380px,92vw)]` |
| Header drawer consistent (left, 300px) | ✅ | `header.tsx` | `side=left`, `w-[300px]` |
| Landing (marketing) nav drawer keeps dark palette | ✅ | `marketing/nav.tsx` | Drawer panel `bg-[var(--mkt-bg)] text-[var(--mkt-text)]`; static Menu/X replaced |
| Desktop behavior unchanged | ✅ | all three | Hamburger element `hidden lg:flex` equivalents preserved |

---

## 3. PWA user app

| Item | Status | Where | Notes |
|---|---|---|---|
| `bottom-nav` safe-area + raised pill | ✅ | `src/components/bottom-nav.tsx` | Rebuilt on `BottomPillNav`; Profile special-active rule preserved via `match` |
| `dashboard/shell` topbar replaces bottom tab bar | ✅ | `src/components/dashboard/shell.tsx` | `BottomPillNav` from `mobileTabs`; header safe-top |

---

## 4. Role panels (PanelShell)

| Item | Status | Where | Notes |
|---|---|---|---|
| Sheet drawer → `MobileNavDrawer` (includes sidebar) | ✅ | `PanelShell.tsx` | `side=left`, `w-[300px]`, legacy `Sheet`/`gridCols`/`TabCell` removed |
| Hamburger = shared `AnimatedHamburger` | ✅ | `PanelShell.tsx` | `md:hidden` (tablet = sidebar only) |
| Topbar sticky moved to PanelShell; safe-top | ✅ | `PanelShell.tsx`, `PanelTopbar.tsx` | `PanelTopbar` back to a plain `<div>`; PanelShell top row carries sticky+safe-top |
| Duplicate `#main-content` removed | ✅ | `PanelShell.tsx` | Root layout remains the single skip-link target |
| Pill nav = `BottomPillNav` w/ `centerAction` | ✅ | `PanelShell.tsx` | `hideBreakpoint="md"`; per-config gadgets incl. label swap |
| Sibling duplication risk `controlsId` | ⚠️ | `PanelShell.tsx` | Hamburgers set `controlsId` drawer id; drawer `id` is passed, not hardcoded |
| Per-page pills: safe-area bottom + tablet rule | ✅ | agency-nav, station-nav, handyman-nav, nanny-nav, hotel-nav | `bottom-[max(1.5rem,calc(env(safe-area-inset-bottom,0px)+1.5rem))]`; `md:hidden` (agency/station were `lg:hidden` → tablet double-nav fixed) |
| agent/driver/realtor pills safe-area | ✅ | `src/app/agent/layout.tsx`, `driver/layout.tsx`, `realtor/layout.tsx` | `max(1rem…)` realtor / `max(1.5rem…)` others |
| Hotel mobile pill on every hotel page | ✅ | `src/app/hotel/layout.tsx` | `<HotelNav />` mounted after `children`; wallet page double-mount removed |
| Hotel wallet page | ✅ | `src/app/hotel/wallet/page.tsx` | Import + `<HotelNav />` removed (layout owns it) |

---

## 5. Cross-cutting checks

| Item | Status | Notes |
|---|---|---|
| Tablets (768–1023) never show sidebar + pill together | ✅ | Tablets get sidebar only (`md:flex`); pills `md:hidden`; panels bar `hideBreakpoint="md"`. Marketing tablets are drawer+expanded nav only |
| Notches / status bars honored via `--safe-top` | ✅ | Marketing, dashboard, PanelShell |
| Keyboard open + ESC close + focus trap/restore | ✅ | Shared drawer primitives |
| 44px+ touch targets | ✅ | Preserved in all swapped controls + critique input (mobile `font-size: 16px`) |
| No meaningless middle-step on iPhone+ | ✅ | `viewport-fit=cover` + `interactiveWidget=resizes-visual` present (unchanged, good) |
| Framers use transform/opacity only | ✅ | Reduced-motion fades via `useReducedMotion` |
| RTL | ✅ | Drawer/backdrop flip via `useIsRtl` |

---

## 6. Decisions moved forward (recorded here)

| Decision | Resolution |
|---|---|
| Keep per-page pills vs moving all into `bottomTabs`/`centerAction` | Keep pills in place; moving would require ~27 page edits + reimplementing Firebase presence toggles (business logic, out of scope). Fix pills locally (safe-area + breakpoints) ✅ |
| Tablet mode for panels | Treat 768–1023 as sidebar-only (matches existing `PanelSidebar hidden md:flex`). No new "More" menu |
| Marketing tablet menu | Drawer (hamburger shows at `lg:hidden`) — marketing has no sidebar |
| Hotel nav | Mount once in hotel layout so **all** hotel pages (incl. deeper routes) get the mobile pill |

---

## 7. Owner-verify checklist (no browser in this environment)

Run once with real devices/BrowserStack before shipping:

- [ ] iPhone Safe-Area: top bars on marketing/landing/dashboard leave the notch clear; bottom pills leave the home indicator clear
- [ ] Android gesture nav: bottom pills float above the gesture bar
- [ ] 320px: pill fits 5 items, drawer width, hamburger reachable
- [ ] Tablet 768px: panels show sidebar (no pill), marketing shows drawer + desktop links
- [ ] Keyboard: Esc closes drawer, focus returns to trigger, Tab cycles the drawer
- [ ] Reduced-motion (OS setting): hamburger morph becomes a crossfade, drawer/pill fade
- [ ] RTL: drawer opens from the right on an `dir=rtl` build
- [ ] Swipe-to-close on drawer (right-to-left swipe only)
- [ ] Keyboard opens drawers: mobile-only but `scripted` test via `aria-controls` target exists
- [ ] Runtime interactions intact: Live toggle, presence on/off, create mission, etc. in each panel user flow