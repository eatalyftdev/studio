import Header from '@/components/header';
import HeroSection from '@/components/sections/hero';
import AboutSection from '@/components/sections/about';
import ServicesSection from '@/components/sections/services';
import RestaurantsSection from '@/components/sections/restaurants';
import HotelsSection from '@/components/sections/hotels';
import OffersSection from '@/components/sections/offers';
import ReviewsSection from '@/components/sections/reviews';
import DownloadAppSection from '@/components/sections/download-app';
import Footer from '@/components/footer';
import PartnersSection from '@/components/sections/partners';
import WalletSection from '@/components/sections/wallet';
import LogisticsSection from '@/components/sections/logistics';
import PartnerWithUsSection from '@/components/sections/partner-with-us';
import ClientHomePage from '@/components/sections/ClientHomePage';
import TripsSection from '@/components/sections/trips';
import AgenciesSection from '@/components/sections/agencies';
import HandymenSection from '@/components/sections/handymen';
import NanniesSection from '@/components/sections/nannies';
import DestinationsSection from '@/components/sections/destinations';
import CreatorsSection from '@/components/sections/creators';

export default function Home() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "EataLyft Technologies Ltd",
    "operatingSystem": "iOS, Android, Web",
    "applicationCategory": "LifestyleApplication, TravelApplication",
    "description": "The all-in-one ecosystem for ride-hailing, food delivery, parcel logistics, and smart services in Cameroon. One app, infinite moves.",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "XAF"
    },
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": "4.9",
      "ratingCount": "1200"
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Header />
      <main className="flex-1">
        <HeroSection />
        <AboutSection />
        <ServicesSection />
        <DestinationsSection />
        <TripsSection />
        <HotelsSection />
        <RestaurantsSection />
        <HandymenSection />
        <NanniesSection />
        <WalletSection />
        <LogisticsSection />
        <AgenciesSection />
        <PartnersSection />
        <CreatorsSection />
        <OffersSection />
        <ReviewsSection />
        <PartnerWithUsSection />
        <DownloadAppSection />
      </main>
      <Footer />
      <ClientHomePage />
    </div>
  );
}
