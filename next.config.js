const { withSentryConfig } = require('@sentry/nextjs');

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: __dirname,
  reactStrictMode: false,
  // Poppins WOFF files are read from disk at runtime by the manifest PDF route
  // (pdf-lib + @pdf-lib/fontkit). Next's static tracer cannot see them, so
  // include them explicitly or the serverless function 500s in production.
  outputFileTracingIncludes: {
    '/api/bus/manifests/[manifestId]/pdf': ['./src/app/fonts/poppins/*.woff'],
  },
  // Vercel build (2 vCPU / 8 GB) OOMs/SIGKILLs in the post-compile bundling
  // phase when webpack's heap overlaps tsc's. These flags reduce peak webpack
  // memory (persistent-cache serialization, worker parallelism, per-package
  // barrel imports), and `build-with-timing.mjs` runs tsc as a SEPARATE
  // sequential process (in-band type-check is disabled below) so the two 4 GB
  // heaps never coexist. Heap cap is 4096 MB (vercel.json) — never raise it to
  // 6144 on Vercel; `tests/sourcemap-deletion-scope.test.ts` pins this.
  experimental: {
    webpackMemoryOptimizations: true,
    // OFF (was true): the build worker duplicates peak memory (own 4GB heap
    // + IPC serialization of ~400 pages) and the 8GB Vercel container
    // SIGKILLs it (fa63444d, 743a7258). Single-process compile is slower
    // but stays under the ceiling with the 4096MB heap cap.
    webpackBuildWorker: false,
    cpus: 1,
    optimizePackageImports: ['framer-motion', 'recharts', 'date-fns', 'lucide-react'],
  },
  // Vercel OOM (2d0d4773): webpack 5's FILESYSTEM cache packs the module graph
  // mid-compile (`PackFileCacheStrategy` / "Serializing big strings"), which
  // pushed the 4096 MB heap past its limit at ~611 s. Production builds are
  // one-shot (the Vercel cache only ever restores the previous deployment's
  // cache, which is exactly the packing spike), so keep the cache in memory.
  webpack: (config, { dev }) => {
    if (!dev) config.cache = false;
    return config;
  },
  // MUST be true, but the maps are NOT meant to be served.
  //
  // Why true: with it off, Sentry receives minified frames as
  // `<script>:1:59189` with no filename or symbol, which is why the
  // `addEventListener` TypeError (release 6bc389c4) had an anonymous stack
  // that could not be attributed to app code.
  //
  // Why it does NOT leak: we pair it with
  // `sourcemaps.deleteSourcemapsAfterUpload` below so the generated maps are
  // uploaded and then removed from `.next/static` before deployment. Deletion
  // deliberately covers `.next/static` only - see the sourcemaps block for why
  // touching `.next/server` breaks the Vercel build.
  //
  // NOTE: the option's TSDoc claims it "Defaults to true". That is wrong for
  // 10.70.0 - getBuildPluginOptions.js line 181 reads
  //   `sentryBuildOptions.sourcemaps?.deleteSourcemapsAfterUpload ?? false`
  // so the effective default is FALSE. Without setting it explicitly the maps
  // stay in .next/static and are publicly downloadable, exposing original
  // source. Set it explicitly.
  //
  // Trade-off: source maps add build-time memory, and this config already OOMs
  // a 2 vCPU / 8 GB Vercel builder. next.config.js caps webpack parallelism
  // (cpus: 1) and vercel.json caps the Node heap at 4096 MB for exactly this
  // reason. Measure the build before merging.
  //
  // productionBrowserSourceMaps stays true: with it off, Sentry receives
  // minified frames with no filename or symbol (see the release 6bc389c4
  // note above). Upload is unchanged — maps are still uploaded to Sentry,
  // then deleted from .next/static so they never ship publicly.
  productionBrowserSourceMaps: false,
  allowedDevOrigins: [
    '*.replit.dev', '*.kirk.replit.dev', '*.riker.replit.dev',
    '*.spock.replit.dev', '*.janeway.replit.dev', '*.picard.replit.dev',
    '*.worf.replit.dev', '*.data.replit.dev',
    '*.repl.co', '*.replit.app',
  ],
  serverExternalPackages: [
    'genkit',
    '@genkit-ai/core',
    '@genkit-ai/ai',
    '@genkit-ai/google-genai',
    '@opentelemetry/instrumentation',
    '@opentelemetry/sdk-node',
    '@hachther/mesomb',
    'firebase-admin',
    'json2csv',
    'rate-limiter-flexible',
    '@firebase/firestore',
    'protobufjs',
    '@grpc/proto-loader',
    '@grpc/grpc-js',
    // Vercel build OOM (fa63444d): pdf-lib + qrcode are large server-only
    // deps (manifest PDF). Keep them out of the webpack worker bundle;
    // Vercel resolves them from node_modules at runtime instead.
    'pdf-lib',
    'qrcode'
  ],
  transpilePackages: ['recharts'],
  async headers() {
    return [
      {
        // Dynamic API routes must never be served stale (proxies, browser
        // back/forward cache). Scoped to /api/* so static assets keep
        // their cache-friendly headers.
        source: '/api/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate, proxy-revalidate' },
          { key: 'Pragma', value: 'no-cache' },
          { key: 'Expires', value: '0' },
        ],
      },
      {
        // PWA / brand icons. Filenames are NOT content-hashed, so `immutable`
        // would pin stale branding for a year; 30 days + stale-while-revalidate
        // gives repeat-visit speed while still allowing a refresh.
        source: '/icons/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=604800' },
        ],
      },
      {
        // Service/vertical illustrations (48px badges + hero art). Same
        // fixed-name caveat as /icons, so the same refreshable policy applies.
        source: '/illustrations/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=604800' },
        ],
      },
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options',  value: 'nosniff' },
          { key: 'X-Frame-Options',          value: 'SAMEORIGIN' },
          { key: 'X-XSS-Protection',         value: '1; mode=block' },
          { key: 'Referrer-Policy',          value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy',       value: 'camera=(), microphone=(), geolocation=(self)' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'Content-Security-Policy',   value: "upgrade-insecure-requests; frame-ancestors 'self'" },
        ],
      },
      {
        // All pages: index by default
        source: '/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1' },
        ],
      },
      {
        // Block internal admin, dispatch, ledger, and API routes
        source: '/(admin|dispatch|ledger|api|_next)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block private driver pages (allow login & signup)
        source: '/driver/(dashboard|history|map|pending|wallet|profile|ride)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block private vendor pages (allow login & signup)
        source: '/vendor/(dashboard|menu|orders|payouts|reports|reviews|wallet|profile)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block private agent pages (allow login)
        source: '/agent/(dashboard|orders|history|payouts|wallet|profile|delivery|ride)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block all agency pages (signup is at /signup/agency)
        source: '/agency/(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block private handyman pages (allow landing /handyman and portfolios)
        source: '/handyman/(dashboard|chats|history|mission|wallet|profile)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block private nanny pages (allow landing /nanny and portfolios)
        source: '/nanny/(dashboard|chats|history|mission|insights|wallet|profile)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block all hotel manager pages (allow /hotels public listing)
        source: '/hotel/(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block all influencer pages (signup at /signup/influencer)
        source: '/influencer/(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block private user pages
        source: '/(dashboard|profile|chat|checkout|settle|wallet|notifications|payout|scan|cart|accountants|history)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block user account & auth pages (login, signup, dashboard, profile)
        source: '/user/(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block auth flows, OTP verification, and account recovery
        source: '/auth/(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/forgot-password',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/verify-email',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block role login/signup/OTP pages (they were previously indexed)
        source: '/(login|signup)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/driver/(login|signup|otp)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/vendor/(login|signup|otp)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/agent/(login|signup|otp)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/handyman/(login|signup|otp)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/nanny/(login|signup|otp)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/hotel/(login|signup|otp)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block creator, station (sub-agent) panels, and their signups
        source: '/creator/(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/station/(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        // Block transactional & personal pages that must not be indexed
        source: '/(app-entry|verify|trips|shop|canceled)(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/track/(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/food/track/(.*)',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/sitemap.xml',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=43200' },
          { key: 'Content-Type', value: 'application/xml; charset=utf-8' },
        ],
      },
      {
        source: '/robots.txt',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400' },
        ],
      },
    ];
  },
  /**
   * Subdomain rewrites — map each role subdomain to the correct path-based panel.
   * These only apply in production (eatalyft.cm subdomains).
   * In development / Replit the middleware + usePanelLink handle routing directly.
   */
  async rewrites() {
    return {
      beforeFiles: [
        // admin.eatalyft.cm → /admin/*
        {
          source: '/:path*',
          has: [{ type: 'host', value: 'admin.eatalyft.cm' }],
          destination: '/admin/:path*',
        },
        // vendor.eatalyft.cm → /vendor/*
        {
          source: '/:path*',
          has: [{ type: 'host', value: 'vendor.eatalyft.cm' }],
          destination: '/vendor/:path*',
        },
        // restaurant.eatalyft.cm → /vendor/* (restaurant is an alias for the vendor panel)
        {
          source: '/:path*',
          has: [{ type: 'host', value: 'restaurant.eatalyft.cm' }],
          destination: '/vendor/:path*',
        },
        // driver.eatalyft.cm → /driver/*
        {
          source: '/:path*',
          has: [{ type: 'host', value: 'driver.eatalyft.cm' }],
          destination: '/driver/:path*',
        },
        // customer.eatalyft.cm → /dashboard/* (customer dashboard)
        {
          source: '/:path*',
          has: [{ type: 'host', value: 'customer.eatalyft.cm' }],
          destination: '/dashboard/:path*',
        },
        // dispatch.eatalyft.cm → /dispatch/*
        {
          source: '/:path*',
          has: [{ type: 'host', value: 'dispatch.eatalyft.cm' }],
          destination: '/dispatch/:path*',
        },
        // agency.eatalyft.cm → /agency/*
        {
          source: '/:path*',
          has: [{ type: 'host', value: 'agency.eatalyft.cm' }],
          destination: '/agency/:path*',
        },
        // creators.eatalyft.cm → /creators/*
        {
          source: '/:path*',
          has: [{ type: 'host', value: 'creators.eatalyft.cm' }],
          destination: '/creators/:path*',
        },
        // ledger.eatalyft.cm → /ledger/*
        {
          source: '/:path*',
          has: [{ type: 'host', value: 'ledger.eatalyft.cm' }],
          destination: '/ledger/:path*',
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      // Consolidated & retired portal redirects
      { source: '/station/login', destination: '/agency/login', permanent: true },
      { source: '/station/signup', destination: '/agency/signup', permanent: true },
      { source: '/station/:path*', destination: '/agency/:path*', permanent: true },
      { source: '/influencer/:path*', destination: '/creator/:path*', permanent: true },
      { source: '/driver/:path*', destination: '/', permanent: true },
      { source: '/agent/:path*', destination: '/', permanent: true },
      { source: '/dispatch/:path*', destination: '/', permanent: true },
      { source: '/vendor/:path*', destination: '/', permanent: true },
      // Merged admin page: legacy modules toggle lives under System now.
      {
        source: '/admin/modules',
        destination: '/admin/settings/modules',
        permanent: true,
      },
      // Merged gateway console: ONE page at /admin/payments?tab=. The old
      // per-tab URLs redirect permanently so bookmarks keep working.
      // /admin/settings/payments (legacy MeSomb form) → providers tab; its
      // content is preserved verbatim in git history, superseded by the vault
      // + providers console (keys are write-only now, never rendered).
      {
        source: '/admin/settings/payments',
        destination: '/admin/payments?tab=providers',
        permanent: true,
      },
      {
        source: '/admin/payments/providers',
        destination: '/admin/payments?tab=providers',
        permanent: true,
      },
      {
        source: '/admin/payments/routing',
        destination: '/admin/payments?tab=routing',
        permanent: true,
      },
      {
        source: '/admin/payments/webhooks',
        destination: '/admin/payments?tab=webhooks',
        permanent: true,
      },
      {
        source: '/admin/payments/cards',
        destination: '/admin/payments?tab=cards',
        permanent: true,
      },
      // User route taxonomy: canonical customer surfaces live under /user/*.
      // Legacy top-level URLs redirect permanently so bookmarks, deep links
      // and already-sent push payloads keep working.
      {
        source: '/notifications',
        destination: '/user/notifications',
        permanent: true,
      },
      {
        source: '/activity',
        destination: '/user/activity',
        permanent: true,
      },
      {
        source: '/settings',
        destination: '/user/settings',
        permanent: true,
      },
      {
        source: '/kyc',
        destination: '/profile/verify',
        permanent: true,
      },
      /*
       * ── Pre-launch link debt ──────────────────────────────────────────────
       *
       * Each entry below is a URL that was linked from somewhere in the app
       * with no page behind it. The source hrefs have now been repointed at the
       * real destinations, and these redirects exist so the original URLs still
       * land somewhere useful: they have been indexed, bookmarked, and pasted
       * into SMS/WhatsApp templates and printed flyers.
       *
       * Redirected at build time, so nothing in src/ has to reference a missing
       * page to keep them alive.
       *
       * 308 (permanent: true) is used only where the old URL was simply WRONG
       * and should leave the index — a mistyped segment order, a root path that
       * never existed.
       *
       * 307 (permanent: false) is used where the document/support desk is
       * expected to ship and the original URL should stay eligible for the
       * index. Promoting one of these is a one-word change once the page lands.
       *
       * Note `check:links` never reads this file, so a stale entry here is
       * invisible to it. Delete an entry only when its page ships.
       */

      // Wrong segment order — the pages exist, the URLs pointed past them.
      { source: '/signup/vendor', destination: '/vendor/signup', permanent: true },
      { source: '/creators/growth', destination: '/creator/growth', permanent: true },
      { source: '/creators/rewards', destination: '/creator/rewards', permanent: true },
      // Canonical customer auth routes. Keep legacy/root entry URLs explicit.
      { source: '/register', destination: '/user/signup', permanent: true },
      { source: '/login', destination: '/user/login', permanent: true },
      // Root /signup is now an alias: the canonical customer signup is
      // /user/signup (WhatsApp OTP flow, shared component). Permanent — the
      // Firebase-OTP page it used to serve is retired.
      { source: '/signup', destination: '/user/signup', permanent: true },

      // Role consolidation (Task 1): creator absorbs influencer; bus-operator
      // login lives at /agency/login; vendor absorbs shop + store. All 308 so
      // the old URLs leave the index.
      { source: '/influencer/login', destination: '/creator/login', permanent: true },
      { source: '/bus/login', destination: '/agency/login', permanent: true },
      { source: '/shop/login', destination: '/vendor/login', permanent: true },
      { source: '/shop/signup', destination: '/vendor/signup', permanent: true },
      { source: '/store/login', destination: '/vendor/login', permanent: true },
      { source: '/store/signup', destination: '/vendor/signup', permanent: true },
      { source: '/store/dashboard', destination: '/vendor/dashboard', permanent: true },
      // Shop dashboard surfaces → closest vendor equivalent.
      { source: '/shop/dashboard', destination: '/vendor/dashboard', permanent: true },
      { source: '/shop/dashboard/orders', destination: '/vendor/orders', permanent: true },
      { source: '/shop/dashboard/wallet', destination: '/vendor/wallet', permanent: true },
      { source: '/shop/dashboard/profile', destination: '/vendor/profile', permanent: true },
      { source: '/shop/dashboard/products', destination: '/vendor/menu', permanent: true },
      ...['/shop/dashboard/categories', '/shop/dashboard/preferences', '/shop/dashboard/support', '/shop/dashboard/upload'].map(
        (source) => ({ source, destination: '/vendor/dashboard', permanent: true }),
      ),
      // Admin is login-only; dispatch lives at /dispatch/*, not /admin/dispatch/*.
      { source: '/admin/signup', destination: '/admin/login', permanent: true },
      { source: '/admin/dispatch/login', destination: '/dispatch/login', permanent: true },
      { source: '/admin/dispatch/signup', destination: '/dispatch/login', permanent: true },
      { source: '/admin/dispatch/dashboard', destination: '/dispatch/dashboard', permanent: true },

      // Policy documents not yet written. Canonical terms stands in for all of
      // them so a user who lands on a legal link reads actual obligations.
      ...['/safety', '/policy', '/protocol', '/fiscal-policy', '/hotel-policy', '/care-terms', '/agency-agreement', '/pro-agreement'].map(
        (source) => ({ source, destination: '/terms', permanent: false }),
      ),
      // Support inboxes: no per-role help desk exists yet.
      ...['/support', '/fleet-support', '/command-support', '/hospitality-support', '/ledger-support'].map(
        (source) => ({ source, destination: '/contact', permanent: false }),
      ),
      // "Help" is a self-service destination, so the FAQ is the better first hop.
      { source: '/help', destination: '/faq', permanent: false },
      // /tracking never existed as a route; the page is /track.
      { source: '/tracking', destination: '/track', permanent: true },
      {
        source: '/:path*',
        has: [{ type: 'header', key: 'x-forwarded-proto', value: 'http' }],
        destination: 'https://eatalyft.cm/:path*',
        permanent: true,
      },
      // Legacy public service URLs → canonical /services/{slug}-service.
      // Single source of truth lives in src/lib/services-config.ts
      // (ACTIVE_SERVICES); next.config.js is .js and cannot import it, so the
      // slugs are mirrored below — keep them in sync. /services/rentals is not
      // in the registry and stays live as a page.
      ...['bus', 'parcel', 'food', 'handyman', 'nanny', 'hotel', 'wallet', 'games', 'shop', 'money-transfer', 'esim', 'gift-cards'].map(
        (slug) => ({
          source: `/services/${slug}`,
          destination: `/services/${slug}-service`,
          permanent: true,
        }),
      ),
      // Same shape for the three inactive services. Their short URLs would
      // otherwise fall through to the in-page fallback in
      // src/app/services/[slug]/page.tsx, which issues the redirect from inside
      // the React tree during hydration — that race is what shipped Minified
      // React error #310 on /services/travel. A router-level 308 never enters
      // the render path at all.
      ...['travel', 'plane-tickets', 'delivery'].map(
        (slug) => ({
          source: `/services/${slug}`,
          destination: `/services/${slug}-service`,
          permanent: true,
        }),
      ),
      // The /services/ride stub page offered nothing the route table could not
      // do, and shipped a Minified React error #310 (hydration mismatch) on
      // mobile and tablet. Routing it here removes the crash and the page.
      { source: '/services/ride', destination: '/ride', permanent: true },
      // Public shop browser has no vendor equivalent; land on the vendor hub.
      // No :path* catch-all here by design: the param-forwarding guard in
      // tests/redirects.test.ts rightly rejects drops, and per policy unknown
      // routes must 404 rather than soft-land somewhere unrelated.
      { source: '/shop', destination: '/vendor', permanent: true },
      // Redirect www → apex domain
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.eatalyft.cm' }],
        destination: 'https://eatalyft.cm/:path*',
        permanent: true,
      },
    ];
  },
  // Type-check and lint run SEQUENTIALLY before `next build` in
  // build-with-timing.mjs (a lone `tsc --noEmit`, then Next's own pass with
  // these ignores), and GitHub Actions (.github/workflows/check.yml) is the
  // blocking gate. Running all three inside one 8 GB container SIGKILLs it:
  // the webpack heap stays resident while Next's type-check pass starts.
  // The redundant in-band type-check/lint is dropped here; nothing about
  // correctness changes, the same commands just run in separate processes.
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        port: '',
        pathname: '/storage/v1/object/**',
      },
      {
        protocol: 'https',
        hostname: 'placehold.co',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'github.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'raw.githubusercontent.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'encrypted-tbn0.gstatic.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.s3.af-south-1.amazonaws.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 's3.af-south-1.amazonaws.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'firebasestorage.googleapis.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.appspot.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '**.s3.amazonaws.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'mesomb.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'mesomb.com',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'www.workconnectjob.com',
        port: '',
        pathname: '/**',
      }
    ],
  },
  env: {
    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,
  },
};

// Source map upload needs an auth token, an org and a project - see
// `canUploadSourceMaps` in @sentry/bundler-plugins. When any is missing,
// Sentry only logs a warning and skips the upload, so we must NOT ask it to
// delete the maps afterwards (see the sourcemaps block below).
const canUploadSourcemaps = Boolean(
  process.env.SENTRY_AUTH_TOKEN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT
);

module.exports = withSentryConfig(nextConfig, {
  silent: true,
  tunnelRoute: '/monitoring',
  webpack: {
    treeshake: {
      removeDebugLogging: true,
    },
  },
  authToken: process.env.SENTRY_AUTH_TOKEN,
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,

  // Build-time source map upload, and removal of the maps afterwards.
  //
  // Deletion is scoped to `.next/static` ONLY, and is requested only when the
  // upload credentials are actually present.
  //
  // Why `.next/server/**/*.map` must never be deleted: Next emits `.nft.json`
  // trace files that list the server chunk maps among their required files.
  // Deleting the maps after the build leaves those traces pointing at files
  // that no longer exist, and Vercel's output packaging step then fails with
  //   ENOENT: no such file or directory, lstat '.next/server/chunks/<id>.js.map'
  // which is exactly how the main build failed at eb744d18 - after
  // "[sourcemap-guard] OK" and after all 398 pages had compiled.
  // Sentry's own default is already `.next/static/**` and nothing else
  // (`createFilesToDeleteAfterUploadPattern`, getBuildPluginOptions.js line
  // 135), so dropping the extra glob restores upstream behaviour. Server maps
  // are never served to the public, so keeping them exposes no source.
  //
  // Why deletion is conditional on credentials: without them Sentry logs
  // "No auth token provided. Will not upload source maps"
  // (`canUploadSourceMaps`, build-plugin-manager.js line 561) but
  // `deleteArtifacts()` still runs unconditionally (handleRunAfterProductionCompile.js
  // line 51). That would delete the maps without ever uploading them and the
  // build guard would pass - a silent, permanent loss of symbolication. With
  // deletion disabled instead, the maps survive in `.next/static`,
  // verify-no-sourcemaps.mjs finds them, and the build fails loudly.
  sourcemaps: {
    deleteSourcemapsAfterUpload: canUploadSourcemaps,
    ...(canUploadSourcemaps
      ? { filesToDeleteAfterUpload: ['.next/static/**/*.map'] }
      : {}),
  },
});
