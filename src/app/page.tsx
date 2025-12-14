
'use client';
import { useState, useEffect } from 'react';
import Header from '@/components/header';
import HeroSection from '@/components/sections/hero';
import ServicesSection from '@/components/sections/services';
import RestaurantsSection from '@/components/sections/restaurants';
import OffersSection from '@/components/sections/offers';
import ReviewsSection from '@/components/sections/reviews';
import DownloadAppSection from '@/components/sections/download-app';
import Footer from '@/components/footer';
import PartnersSection from '@/components/sections/partners';
import WalletSection from '@/components/sections/wallet';
import LogisticsSection from '@/components/sections/logistics';
import PartnerWithUsSection from '@/components/sections/partner-with-us';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { MessageSquare } from 'lucide-react';
import LoadingSpinner from '@/components/loading-spinner';
import { useUser } from '@/firebase';

export default function Home() {
  const { isUserLoading } = useUser();
  const [showLoader, setShowLoader] = useState(true);

  useEffect(() => {
    // Hide loader once Firebase has determined auth state
    if (!isUserLoading) {
      setShowLoader(false);
    }
  }, [isUserLoading]);

  const phoneNumber = "237676998732";
  const whatsappMessage = encodeURIComponent("Hello Eatalyft! I have a question.");
  const whatsappLink = `https://wa.me/${phoneNumber}?text=${whatsappMessage}`;

  if (showLoader) {
    return <LoadingSpinner />;
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        <HeroSection />
        <ServicesSection />
        <RestaurantsSection />
        <WalletSection />
        <LogisticsSection />
        <PartnersSection />
        <OffersSection />
        <ReviewsSection />
        <PartnerWithUsSection />
        <DownloadAppSection />
      </main>
      <Footer />
       <Button asChild className="fixed bottom-6 right-6 h-16 w-16 rounded-full shadow-2xl z-40 animate-bounce">
          <Link href={whatsappLink} target="_blank">
              <MessageSquare className="h-8 w-8" />
              <span className="sr-only">Chat on WhatsApp</span>
          </Link>
      </Button>
    </div>
  );
}
