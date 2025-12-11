import Header from '@/components/header';
import HeroSection from '@/components/sections/hero';
import ServicesSection from '@/components/sections/services';
import RestaurantsSection from '@/components/sections/restaurants';
import OffersSection from '@/components/sections/offers';
import ReviewsSection from '@/components/sections/reviews';
import DownloadAppSection from '@/components/sections/download-app';
import Footer from '@/components/footer';
import { FirebaseClientProvider } from '@/firebase';
import PartnersSection from '@/components/sections/partners';
import WalletSection from '@/components/sections/wallet';
import LogisticsSection from '@/components/sections/logistics';
import PartnerWithUsSection from '@/components/sections/partner-with-us';

export default function Home() {
  return (
    <FirebaseClientProvider>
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
      </div>
    </FirebaseClientProvider>
  );
}
