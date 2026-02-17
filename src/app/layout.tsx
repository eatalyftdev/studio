
import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { FirebaseClientProvider } from '@/firebase';
import { LanguageProvider } from '@/lib/i18n.tsx';
import { CartProvider } from '@/context/cart-context';
import AppInitializer from '@/components/AppInitializer';
import CookieConsent from '@/components/CookieConsent';
import InstallPrompt from '@/components/InstallPrompt';

export const viewport: Viewport = {
  themeColor: '#221010',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: {
    default: 'EataLyft Technologies Ltd | One App, Infinite Moves',
    template: '%s | EataLyft Technologies Ltd',
  },
  description: 'The all-in-one ecosystem for ride-hailing, food delivery, parcel logistics, and smart services in Cameroon. One tap to unlock your world.',
  keywords: ['ride hailing cameroon', 'food delivery douala', 'parcel delivery africa', 'logistics management', 'eatalyft', 'smart mobility', 'on-demand services'],
  authors: [{ name: 'EataLyft Technologies Ltd' }],
  metadataBase: new URL('https://eatalyft.cm'),
  applicationName: 'EataLyft Technologies Ltd',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'EataLyft',
  },
  formatDetection: {
    telephone: false,
  },
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://eatalyft.cm',
    siteName: 'EataLyft Horizon',
    title: 'EataLyft Technologies Ltd | One App, Infinite Moves',
    description: 'Rides, food, and logistics unified in one smart ecosystem.',
    images: [
      {
        url: '/favicon.png',
        width: 512,
        height: 512,
        alt: 'EataLyft Technologies Ltd - One App, Infinite Moves',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EataLyft Technologies Ltd | One App, Infinite Moves',
    description: 'Your world of convenience in a single tap.',
    images: ['/favicon.png'],
    creator: '@eatalyft',
  },
  manifest: '/manifest.json',
  icons: {
    icon: '/favicon.ico',
    shortcut: '/favicon.ico',
    apple: '/favicon.png',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;500;700&family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" rel="stylesheet" />
      </head>
      <body className="font-body antialiased bg-background text-foreground overflow-x-hidden min-h-screen" suppressHydrationWarning>
        <FirebaseClientProvider>
          <LanguageProvider>
            <CartProvider>
              <AppInitializer>
                {children}
                <CookieConsent />
                <InstallPrompt />
              </AppInitializer>
            </CartProvider>
          </LanguageProvider>
        </FirebaseClientProvider>
        <Toaster />
      </body>
    </html>
  );
}
