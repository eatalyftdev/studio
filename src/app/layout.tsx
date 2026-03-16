import type { Metadata, Viewport } from 'next';
import { Noto_Sans, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { FirebaseClientProvider } from '@/firebase';
import { LanguageProvider } from '@/lib/i18n.tsx';
import { CartProvider } from '@/context/cart-context';
import { SocketProvider } from '@/context/socket-context';
import AppInitializer from '@/components/AppInitializer';
import CookieConsent from '@/components/CookieConsent';
import StructuredData from '@/components/StructuredData';
import { getDb } from '@/ai/firebase';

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
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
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

  const title = seoData.title || 'EataLyft | One App, Infinite Moves, Unlimited Possibilities';
  const description = seoData.description || 'The all-in-one ecosystem for ride-hailing, food delivery, and smart logistics.';
  const keywords = seoData.keywords || 'ride-hailing, food delivery, cameroon, logistics';
  const ogImage = seoData.ogImage || '/favicon.png';
  const favicon = seoData.faviconUrl || '/favicon.ico';

  return {
    title: {
      default: title,
      template: `%s | ${title.split('|')[0].trim()}`,
    },
    description,
    keywords: typeof keywords === 'string' ? keywords.split(',').map((k: string) => k.trim()) : keywords,
    alternates: { canonical: 'https://eatalyft.cm' },
    authors: [{ name: 'EataLyft' }],
    metadataBase: new URL('https://eatalyft.cm'),
    applicationName: 'EataLyft',
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: 'EataLyft',
    },
    icons: {
      icon: favicon,
      shortcut: favicon,
      apple: seoData.logoUrl || '/favicon.png',
    },
    openGraph: {
      type: 'website',
      locale: 'en_US',
      url: 'https://eatalyft.cm',
      siteName: 'EataLyft Horizon',
      title,
      description,
      images: [{ url: ogImage }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImage],
      creator: seoData.twitterHandle || '@eatalyft',
    },
    manifest: '/manifest.json',
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${notoSans.variable} ${plusJakarta.variable}`}>
      <head suppressHydrationWarning>
        {/* Capture beforeinstallprompt before ANY React code mounts */}
        <script dangerouslySetInnerHTML={{ __html: `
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
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
          rel="stylesheet"
        />
        {/* iOS PWA — full standalone mode support */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="EataLyft" />
        <link rel="apple-touch-icon" sizes="192x192" href="/icons/icon-192x192.png" />
        <link rel="apple-touch-icon" sizes="512x512" href="/icons/icon-512x512.png" />
        {/* Mask icon for Safari pinned tabs */}
        <link rel="mask-icon" href="/favicon.png" color="#f20d0d" />
        {/* MS Tile */}
        <meta name="msapplication-TileColor" content="#f20d0d" />
        <meta name="msapplication-TileImage" content="/icons/icon-192x192.png" />
        <StructuredData />
      </head>
      <body className="font-body antialiased bg-background text-foreground overflow-x-hidden min-h-screen w-full" suppressHydrationWarning>
        <FirebaseClientProvider>
          <LanguageProvider>
            <CartProvider>
              <SocketProvider>
                <AppInitializer>
                  {children}
                  <CookieConsent />
                </AppInitializer>
              </SocketProvider>
            </CartProvider>
          </LanguageProvider>
        </FirebaseClientProvider>
        <Toaster />
      </body>
    </html>
  );
}
