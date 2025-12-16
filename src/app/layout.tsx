
'use client';

import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { FirebaseClientProvider } from '@/firebase';
import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { LanguageProvider } from '@/lib/i18n.tsx';
import { doc, getDoc } from 'firebase/firestore';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import MaintenancePage from './maintenance/page';

const siteConfig = {
  name: "Eatalyft Horizon",
  url: "https://eatalyft.cm",
  ogImage: "https://eatalyft.cm/og-image.png",
  description: "One App, Infinite Moves. Your world of convenience in a single tap. Rides, food, deliveries, and more—all unified in the Eatalyft ecosystem.",
  links: {
    twitter: "https://twitter.com/eatalyft",
    facebook: "https://www.facebook.com/Eatalyft/",
  },
}

function PwaRedirect() {
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const firestore = useFirestore();

  useEffect(() => {
    const handleRedirect = async () => {
      // This logic now runs only on the client, inside useEffect
      if (window.matchMedia('(display-mode: standalone)').matches) {
        if (!isUserLoading && user && pathname === '/') {
            if (!firestore) return; // Guard clause to ensure firestore is initialized
            const adminDoc = await getDoc(doc(firestore, 'admins', user.uid));
            if (adminDoc.exists()) {
                router.replace('/admin/dashboard');
                return;
            }
            const agentDoc = await getDoc(doc(firestore, 'agents', user.uid));
            if (agentDoc.exists()) {
                router.replace('/agent/dashboard');
                return;
            }
             const driverDoc = await getDoc(doc(firestore, 'drivers', user.uid));
            if (driverDoc.exists()) {
                router.replace('/driver/dashboard');
                return;
            }
            const vendorDoc = await getDoc(doc(firestore, 'vendors', user.uid));
            if (vendorDoc.exists()) {
                router.replace('/vendor/dashboard');
                return;
            }
            router.replace('/dashboard');
        }
      }
    };
    handleRedirect();
  }, [user, isUserLoading, router, pathname, firestore]);

  return null;
}

function AppInitializer({ children }: { children: React.ReactNode }) {
  const firestore = useFirestore();
  const { user } = useUser();
  
  const settingsRef = useMemoFirebase(() => {
    if (!firestore) return null;
    return doc(firestore, 'settings', 'global');
  }, [firestore]);

  const { data: settings, isLoading } = useDoc(settingsRef);

  const isAdmin = user && user.email === 'admin@eatalyft.cm';

  if (isLoading) {
    return (
        <html lang="en" suppressHydrationWarning>
            <body><Toaster /></body>
        </html>
    );
  }

  if (settings?.maintenanceMode && !isAdmin) {
     return (
        <html lang="en" suppressHydrationWarning>
            <head>
            <link rel="manifest" href="/manifest.json" />
            <meta name="theme-color" content="#180a0a" />
            </head>
            <body className="font-body antialiased">
                <MaintenancePage />
                <Toaster />
            </body>
        </html>
    );
  }
  
  return (
    <>
      <PwaRedirect />
      {children}
    </>
  );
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
            <AppInitializer>
              {children}
            </AppInitializer>
          </LanguageProvider>
        </FirebaseClientProvider>
        <Toaster />
      </body>
    </html>
  );
}
