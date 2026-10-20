# Eatalyft auth-page asset pack (original vector art)

```
heroes/    hero-user, hero-agency, hero-station, hero-agent, hero-creator, hero-vendor, hero-hotel,
           hero-realtor, hero-handyman, hero-nanny, hero-admin, hero-ops   (720x900 portrait, dark panel)
states/    success (animated check), pending-review (account awaiting approval), otp-whatsapp, kyc-id   (200x200)
bg-form-light.svg, bg-form-dark.svg    (1200x900 soft background for the form side)
```
Role to hero: creator also serves the former influencer role; vendor serves shop/store/pharmacy/grocery/restaurant; `hero-ops` serves dispatch, ledger and staff; agent, station and agency have their own.

## Using them
- Use as `<img src>` or CSS `background-image` (with `unoptimized` for `next/image`). **Do not inline** them: scene ids repeat across files. They are standalone documents, so `<img>` is safe, and their small CSS animations (success check, pending clock, KYC scan line) run inside `<img>`; all of them respect `prefers-reduced-motion`.
- Heroes use `preserveAspectRatio="xMidYMid slice"` so they behave like `object-fit: cover`. Desktop split panel: show the full portrait. Tablet/mobile banner: crop with `object-fit: cover; object-position: top` (the framed illustration sits in the top 60%; the lower 40% is dark space for live text).
- No text is baked into the art: headlines, benefits and buttons are live HTML on top (the bottom gradient keeps white text readable, contrast above 7:1 on the dark base).
- Colors follow the Eatalyft tokens (`dashboard-tokens.css`): brand red `#DC2626`, ink `#0A0A0A`, each role adds one accent glow.
- Decorative only: give the `<img>` an empty `alt=""`.
