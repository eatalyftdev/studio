import type { Metadata, Viewport } from 'next';
import { Noto_Sans, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { FirebaseClientProvider } from '@/firebase';
import { LanguageProvider } from '@/lib/i18n';
import { CartProvider } from '@/context/cart-context';
import { SocketProvider } from '@/context/socket-context';
import AppInitializer from '@/components/AppInitializer';
import CookieConsent from '@/components/CookieConsent';
import StructuredData from '@/components/StructuredData';
import OfflineDetector from '@/components/OfflineDetector';
import OfflineQueueBanner from '@/components/OfflineQueueBanner';
import LogoutSyncListener from '@/components/LogoutSyncListener';
import { getDb } from '@/ai/firebase';
import { LayoutMonitorProvider } from '@/context/layout-monitor-context';

const notoSans = Noto_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-noto-sans',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#221010',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  minimumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-visual',
};

export async function generateMetadata(): Promise<Metadata> {
  let seoData: any = {};
  
  try {
      const db = getDb();
      if (db) {
          const snap = await db.doc('system/settings/seo/config').get();
          if (snap.exists) {
              seoData = snap.data();
          }
      }
  } catch (error) {
      console.warn("[Metadata Engine] Registry latent, using fallback nodes.");
  }

  const title = seoData.title || 'EataLyft – Ride-Hailing, Food & Delivery in Bamenda, Cameroon';
  const description = seoData.description || 'Book affordable rides, order food & send packages across Bamenda and Cameroon. EataLyft — your all-in-one transport and delivery super app.';
  const keywords = seoData.keywords || 'ride-hailing Cameroon, food delivery Bamenda, parcel delivery Cameroon, EataLyft, taxi Bamenda, moto taxi Cameroon, livraison nourriture Cameroun, bus ticket Cameroon, handyman Bamenda, nanny service Cameroon';
  // If Firestore provides a custom OG image, use it; otherwise let the
  // file-based opengraph-image.tsx (1200×630 branded image) take over.
  const ogImage: string | undefined = seoData.ogImage || undefined;
  const favicon = seoData.faviconUrl || '/favicon.ico';

  return {
    title: {
      default: title,
      template: `%s | ${title.split('|')[0].trim()}`,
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
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: 'EataLyft',
    },
    icons: {
      icon: [
        { url: '/icons/icon-16x16.png',  sizes: '16x16',  type: 'image/png' },
        { url: '/icons/icon-32x32.png',  sizes: '32x32',  type: 'image/png' },
        { url: '/icons/icon-96x96.png',  sizes: '96x96',  type: 'image/png' },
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
  };
}

import { SubdomainProvider } from '@/lib/subdomainContext';
import { ModalRenderer } from '@/components/ModalRenderer';

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${notoSans.variable} ${plusJakarta.variable}`}>
      <head suppressHydrationWarning>
        {/* Capture beforeinstallprompt before ANY React code mounts */}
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
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
          rel="stylesheet"
        />
        {/* iOS PWA — full standalone mode support */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="EataLyft" />
        {/* Apple touch icons — all sizes for every iPhone/iPad generation */}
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
        {/* Standard favicons */}
        <link rel="icon" type="image/png" sizes="32x32" href="/icons/icon-32x32.png" />
        <link rel="icon" type="image/png" sizes="16x16" href="/icons/icon-16x16.png" />
        <link rel="icon" type="image/png" sizes="96x96" href="/icons/icon-96x96.png" />
        {/* iOS PWA splash / startup screens — one per device model */}
        {/* iPhone SE 1st gen */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 320px) and (device-height: 568px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-640x1136.png" />
        {/* iPhone 6/7/8, SE 2nd/3rd gen */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-750x1334.png" />
        {/* iPhone 6/7/8 Plus */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 414px) and (device-height: 736px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1242x2208.png" />
        {/* iPhone X / XS / 11 Pro */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1125x2436.png" />
        {/* iPhone XR / 11 */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-828x1792.png" />
        {/* iPhone XS Max / 11 Pro Max */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1242x2688.png" />
        {/* iPhone 12 / 12 Pro / 13 / 13 Pro / 14 */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1170x2532.png" />
        {/* iPhone 12 Pro Max / 13 Pro Max / 14 Plus */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1284x2778.png" />
        {/* iPhone 14 Pro / 15 / 15 Pro */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1179x2556.png" />
        {/* iPhone 14 Pro Max / 15 Plus / 15 Pro Max */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" href="/splash/splash-1290x2796.png" />
        {/* iPad Mini / iPad Air 9.7" */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-1536x2048.png" />
        {/* iPad 10th gen */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 810px) and (device-height: 1080px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-1620x2160.png" />
        {/* iPad Air 10.9" */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 820px) and (device-height: 1180px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-1640x2360.png" />
        {/* iPad Pro 11" / iPad Air 11" M2 */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-1668x2388.png" />
        {/* iPad Pro 12.9" / iPad Pro 13" M4 */}
        <link rel="apple-touch-startup-image" media="screen and (device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2) and (orientation: portrait)" href="/splash/splash-2048x2732.png" />
        {/* Mask icon for Safari pinned tabs */}
        <link rel="mask-icon" href="/favicon.png" color="#f20d0d" />
        {/* MS Tiles / Windows */}
        <meta name="msapplication-TileColor" content="#f20d0d" />
        <meta name="msapplication-TileImage" content="/icons/icon-144x144.png" />
        <meta name="msapplication-square70x70logo"   content="/icons/icon-72x72.png" />
        <meta name="msapplication-square150x150logo" content="/icons/icon-152x152.png" />
        <meta name="msapplication-square310x310logo" content="/icons/icon-384x384.png" />
        <StructuredData />
      </head>
      <body className="font-body antialiased bg-background text-foreground min-h-dvh w-full" suppressHydrationWarning>
        <SubdomainProvider>
          <LayoutMonitorProvider>
            <FirebaseClientProvider>
              <LanguageProvider>
                <CartProvider>
                  <SocketProvider>
                    <AppInitializer>
                      <main className="flex-1 flex flex-col min-h-dvh w-full">
                        {children}
                      </main>
                      <CookieConsent />
                    </AppInitializer>
                  </SocketProvider>
                </CartProvider>
              </LanguageProvider>
            </FirebaseClientProvider>
          </LayoutMonitorProvider>
          <LogoutSyncListener />
          <Toaster />
          <OfflineDetector />
          <OfflineQueueBanner />
          <ModalRenderer />
        </SubdomainProvider>
      </body>
    </html>
  );
}

