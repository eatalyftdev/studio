import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { ThemeProvider } from 'next-themes';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { FirebaseClientProvider } from '@/firebase';
import { LanguageProvider } from '@/lib/i18n';
import { CurrencyProvider } from '@/lib/currency';
import { CartProvider } from '@/context/cart-context';
import { SocketProvider } from '@/context/socket-context';
import AppInitializer from '@/components/AppInitializer';
import { PromptManager } from '@/components/prompts/PromptManager';
import StructuredData from '@/components/StructuredData';
import OfflineDetector from '@/components/OfflineDetector';
import OfflineQueueBanner from '@/components/OfflineQueueBanner';
import LogoutSyncListener from '@/components/LogoutSyncListener';
import { LayoutMonitorProvider } from '@/context/layout-monitor-context';
import { getAdminClient } from '@/lib/supabase/admin';
import { AuthListener } from '@/components/auth/AuthListener';
import SiteEnhancements from '@/components/SiteEnhancements';
import { Analytics } from '@vercel/analytics/next';

const poppins = localFont({
  src: [
    { path: './fonts/poppins/Poppins-300.woff2', weight: '300', style: 'normal' },
    { path: './fonts/poppins/Poppins-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/poppins/Poppins-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/poppins/Poppins-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/poppins/Poppins-700.woff2', weight: '700', style: 'normal' },
    { path: './fonts/poppins/Poppins-800.woff2', weight: '800', style: 'normal' },
  ],
  variable: '--font-poppins',
  display: 'swap',
  fallback: ['system-ui', 'sans-serif'],
});

export const viewport: Viewport = {
  themeColor: '#09090B',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-visual',
};

export async function generateMetadata(): Promise<Metadata> {
  let seoData: any = {};

  try {
    const supabase = getAdminClient();
    const { data } = await supabase!
      .from('app_settings')
      .select('key, value')
      .like('key', 'seo.%');

    if (data) {
      seoData = Object.fromEntries(
        data.map((r: any) => [r.key.replace('seo.', ''), r.value])
      );
    }
  } catch {
    console.warn('[Metadata Engine] Registry latent, using fallback nodes.');
  }

  const title       = seoData.title       || 'EataLyft – Ride-Hailing, Food & Delivery in Bamenda, Cameroon';
  const description = seoData.description || 'Book affordable rides, order food & send packages across Bamenda and Cameroon. EataLyft — your all-in-one transport and delivery super app.';
  const keywords    = seoData.keywords    || 'ride-hailing Cameroon, food delivery Bamenda, parcel delivery Cameroon, EataLyft, taxi Bamenda, moto taxi Cameroon, livraison nourriture Cameroun, bus ticket Cameroon, handyman Bamenda, nanny service Cameroon';
  // src/app/opengraph-image.tsx auto-generates /opengraph-image, and
  // metadataBase above resolves it. Falling back to undefined instead left
  // 40 pages with no og:image at all, which the scan flagged on each one.
  const ogImage: string = seoData.ogImage || '/opengraph-image';
  const favicon                     = seoData.faviconUrl || '/favicon.ico';
  const googleSiteVerification      = process.env.GOOGLE_SITE_VERIFICATION;

  return {
    title: {
      default: title,
      template: '%s | EataLyft',
    },
    description,
    keywords: typeof keywords === 'string' ? keywords.split(',').map((k: string) => k.trim()) : keywords,
    alternates: {
      canonical: 'https://eatalyft.cm',
      languages: {
        'en-CM': 'https://eatalyft.cm',
        'fr-CM': 'https://eatalyft.cm',
        'x-default': 'https://eatalyft.cm',
      },
    },
    authors: [{ name: 'EataLyft' }],
    metadataBase: new URL('https://eatalyft.cm'),
    applicationName: 'EataLyft',
    ...(googleSiteVerification ? { verification: { google: googleSiteVerification } } : {}),
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: 'EataLyft',
    },
    icons: {
      icon: [
        { url: '/icons/icon-16x16.png',   sizes: '16x16',  type: 'image/png' },
        { url: '/icons/icon-32x32.png',   sizes: '32x32',  type: 'image/png' },
        { url: '/icons/icon-96x96.png',   sizes: '96x96',  type: 'image/png' },
        { url: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
        { url: favicon },
      ],
      shortcut: '/icons/icon-32x32.png',
      apple: [
        { url: '/icons/icon-57x57.png',   sizes: '57x57' },
        { url: '/icons/icon-60x60.png',   sizes: '60x60' },
        { url: '/icons/icon-72x72.png',   sizes: '72x72' },
        { url: '/icons/icon-76x76.png',   sizes: '76x76' },
        { url: '/icons/icon-114x114.png', sizes: '114x114' },
        { url: '/icons/icon-120x120.png', sizes: '120x120' },
        { url: '/icons/icon-144x144.png', sizes: '144x144' },
        { url: '/icons/icon-152x152.png', sizes: '152x152' },
        { url: '/icons/icon-180x180.png', sizes: '180x180' },
      ],
    },
    openGraph: {
      type: 'website',
      locale: 'en_CM',
      alternateLocale: ['fr_CM'],
      url: 'https://eatalyft.cm',
      siteName: 'EataLyft',
      title,
      description,
      images: ogImage
        ? [{ url: ogImage, width: 1200, height: 630, alt: 'EataLyft – Cameroon Super App' }]
        : undefined,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ogImage ? [ogImage] : undefined,
      creator: seoData.twitterHandle || '@eatalyft',
    },
    manifest: '/manifest.json',
    other: {
      'last-updated': '2026-08-18',
    },
  };
}

import { SubdomainProvider } from '@/lib/subdomainContext';
import { ModalRenderer } from '@/components/ModalRenderer';
import { TooltipProvider } from '@/components/ui/tooltip';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={poppins.variable}>
      <head suppressHydrationWarning>
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: `
          window.__pwa_install_prompt = null;
          window.__pwa_install_listeners = [];
          window.addEventListener('beforeinstallprompt', function(e) {
            e.preventDefault();
            window.__pwa_install_prompt = e;
            window.__pwa_install_listeners.forEach(function(fn) { fn(e); });
          });
          window.addEventListener('appinstalled', function() {
            window.__pwa_just_installed = true;
            window.__pwa_install_prompt = null;
          });
        `.trim() }} />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="EataLyft" />
        <link rel="apple-touch-icon" href="/icons/icon-180x180.png" />
        <link rel="apple-touch-icon" sizes="57x57"   href="/icons/icon-57x57.png" />
        <link rel="apple-touch-icon" sizes="60x60"   href="/icons/icon-60x60.png" />
        <link rel="apple-touch-icon" sizes="72x72"   href="/icons/icon-72x72.png" />
        <link rel="apple-touch-icon" sizes="76x76"   href="/icons/icon-76x76.png" />
        <link rel="apple-touch-icon" sizes="114x114" href="/icons/icon-114x114.png" />
        <link rel="apple-touch-icon" sizes="120x120" href="/icons/icon-120x120.png" />
        <link rel="apple-touch-icon" sizes="144x144" href="/icons/icon-144x144.png" />
        <link rel="apple-touch-icon" sizes="152x152" href="/icons/icon-152x152.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/icon-180x180.png" />
        <link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32x32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/icons/icon-16x16.png" />
        <link rel="icon" type="image/png" sizes="96x96" href="/icons/icon-96x96.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-640x1136.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-750x1334.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1242x2208.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1125x2436.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-828x1792.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1242x2688.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1170x2532.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1284x2778.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1179x2556.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1290x2796.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-1536x2048.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 810px) and (device-height: 1080px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-1620x2160.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 820px) and (device-height: 1180px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-1640x2360.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-1668x2388.png" />
        <link rel="apple-touch-startup-image" media="screen and (device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-2048x2732.png" />
        <link rel="mask-icon" href="/favicon.png" color="#f20d0d" />
        <meta name="msapplication-TileColor" content="#f20d0d" />
        <meta name="msapplication-TileImage" content="/icons/icon-144x144.png" />
        <meta name="msapplication-square70x70logo"   content="/icons/icon-72x72.png" />
        <meta name="msapplication-square150x150logo" content="/icons/icon-152x152.png" />
        <meta name="msapplication-square310x310logo" content="/icons/icon-384x384.png" />
        <StructuredData />
      </head>
      <body className="font-body antialiased bg-background text-foreground min-h-dvh w-full overflow-x-hidden" suppressHydrationWarning>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem
          disableTransitionOnChange
          storageKey="theme"
        >
          {/* ── ONE TooltipProvider for the entire client tree ──
             Above every layout (marketing, every PanelShell), every modal,
             portal, drawer and the PWA notification UI, so Radix tooltip
             context always exists. `SafeTooltip` in @/components/ui/tooltip
             adds a nested provider only when it is missing, which keeps
             isolated mounts (portals, storybook-style islands) safe too. */}
          <TooltipProvider>
          <AuthListener />
          <SubdomainProvider>
            <LayoutMonitorProvider>
              <FirebaseClientProvider>
                <LanguageProvider>
                  <CurrencyProvider>
                  <CartProvider>
                    <SocketProvider>
                      <AppInitializer>
                        <main
        id="main-content"
        tabIndex={-1}
        /* clip, not hidden: `overflow-x: hidden` computes `overflow-y: visible`
           to `auto` (CSS overflow), which made <main> its own scroll container
           and swallowed the wheel on every page. `clip` does not promote the
           other axis, so the document stays the single scroller. */
        className="flex-1 flex flex-col min-h-dvh w-full overflow-x-clip"
      >
                          {children}
                        </main>
                        <PromptManager />
                      </AppInitializer>
                    </SocketProvider>
                  </CartProvider>
                  </CurrencyProvider>
                </LanguageProvider>
              </FirebaseClientProvider>
            </LayoutMonitorProvider>
            <LogoutSyncListener />
            <Toaster />
            <OfflineDetector />
            <OfflineQueueBanner />
            <ModalRenderer />
            <SiteEnhancements />
            <Analytics />
          </SubdomainProvider>
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
