# Focused-core dashboard and service verification

## Implemented

The web customer dashboard service grid now presents Bus Booking, Hotel Stays, Handyman, Nanny & Care, Agent Delivery, Agent Shopping, and EataPay. Ride and Food cards and the Quick Ride banner were removed from the active dashboard presentation. The dashboard promo carousel and search header now point to hotels, care, and the focused services hub instead of rides or food.

The mobile customer home now presents bus, hotel, handyman, and Agent fulfillment cards; its promo carousel no longer promotes food or rides; its primary tab bar now contains Home, Services, Wallet, and Profile. The mobile services hub was redesigned with focused-core cards, service filters, appropriate imagery, and Agent fulfillment messaging. Legacy mobile ride and food screens remain in the source but are no longer exposed in the primary customer navigation.

The web service hub, bus service page, hotel service page, handyman service page, and nanny/care service page were refreshed with customer-focused copy, updated information hierarchy, active-core language, and XAF/EataPay payment context.

The web 404 page was redesigned with EataLyft core branding. Authenticated users receive a role-aware dashboard action based on their Firestore role; unauthenticated visitors receive a homepage action. A secondary back action is also available.

## Validation

`npm run typecheck` passed. `git diff --check` passed. The production Next.js build completed successfully, including static generation for 331 pages. The mobile customer Expo package has no installed `node_modules` in the sandbox, so its native typecheck was skipped; the edited screens are TypeScript/TSX source and should be checked in the mobile workspace before native release.

The local 404 browser preview returned the global enhancement shell but did not expose the route body text in the captured DOM, despite the `_not-found` bundle compiling successfully in the development server log. The production build did compile `_not-found` and the updated affected routes successfully.
