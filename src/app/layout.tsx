
'use client';

import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { FirebaseClientProvider, useUser } from '@/firebase';
import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { LanguageProvider } from '@/lib/i18n.tsx';

const siteConfig = {
  name: "Eatalyft Horizon",
  url: "https://eatalyft.cm", // Replace with your actual domain
  ogImage: "https://eatalyft.cm/og-image.png", // Replace with your actual domain
  description: "One App, Infinite Moves. Your world of convenience in a single tap. Rides, food, deliveries, and more—all unified in the Eatalyft ecosystem.",
  links: {
    twitter: "https://twitter.com/eatalyft",
    facebook: "https://www.facebook.com/Eatalyft/",
  },
}

/*
export const metadata: Metadata = {
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  keywords: [
    "Eatalyft",
    "Ride Hailing",
    "Food Delivery",
    "Parcel Delivery",
    "Handyman Services",
    "Nanny Services",
    "Cameroon",
    "Douala",
    "Yaounde",
  ],
  authors: [
    {
      name: "Eatalyft",
      url: siteConfig.url,
    },
  ],
  creator: "Eatalyft",
  manifest: "/manifest.json",
  metadataBase: new URL(siteConfig.url),
  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteConfig.url,
    title: siteConfig.name,
    description: siteConfig.description,
    siteName: siteConfig.name,
    images: [
      {
        url: siteConfig.ogImage,
        width: 1200,
        height: 630,
        alt: siteConfig.name,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name,
    description: siteConfig.description,
    images: [siteConfig.ogImage],
    creator: "@eatalyft",
  },
  icons: {
    icon: "/favicon.ico",
    apple: "/icons/icon-192x192.png",
  },
};
*/

function PwaRedirect() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches) {
      if (!isUserLoading && user && pathname === '/') {
        // TODO: This is a simplified role check. In a real app, you would
        // have a more robust way to determine the user's primary role.
        if (user.email?.includes('admin')) {
          router.replace('/admin/dashboard');
        } else {
          // This could be /driver/dashboard, /vendor/dashboard, etc.
          // For now, we default to the user dashboard.
          router.replace('/dashboard');
        }
      }
    }
  }, [user, isUserLoading, router, pathname]);

  return null;
}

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
          href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;500;700&family=Space+Grotesk:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" rel="stylesheet" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#180a0a" />
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
      </head>
      <body className="font-body antialiased">
        <FirebaseClientProvider>
          <LanguageProvider>
            <PwaRedirect />
            {children}
          </LanguageProvider>
        </FirebaseClientProvider>
        <Toaster />
      </body>
    </html>
  );
}
