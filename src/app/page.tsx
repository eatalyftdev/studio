import type { Metadata } from 'next';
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

export const metadata: Metadata = {
  title: 'EataLyft – Ride-Hailing, Food & Delivery in Bamenda, Cameroon',
  description: 'Book affordable rides, order food & send packages across Bamenda and Cameroon. Download EataLyft — your all-in-one transport and delivery super app.',
  keywords: ['ride hailing Cameroon', 'food delivery Bamenda', 'parcel delivery Cameroon', 'EataLyft', 'taxi Bamenda', 'moto taxi Cameroon', 'livraison Cameroun', 'bus ticket Cameroon', 'super app Cameroon'],
  alternates: { canonical: 'https://eatalyft.cm' },
  openGraph: {
    title: 'EataLyft – Ride-Hailing, Food & Delivery in Bamenda, Cameroon',
    description: 'Book affordable rides, order food & send packages across Bamenda and Cameroon. One app, infinite moves.',
    url: 'https://eatalyft.cm',
    type: 'website',
  },
};

export default function Home() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "EataLyft",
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
        <section className="hero-section">
          <HeroSection />
        </section>

        <section className="section">
           <AboutSection />
        </section>

        <section className="section">
          <ServicesSection />
        </section>

        {/* Role Portal Links Section (New) */}
        <section className="section role-portals">
          <p className="eyebrow">Access Your Portal</p>
          <h2>Built for every role on the platform</h2>

          <div className="grid-cols mt-8">
            <div className="card">
              <p className="card-label">For Restaurants & Stores</p>
              <h3 className="card-title">Vendor Dashboard</h3>
              <p>Manage your menu, orders, and earnings in one place.</p>
              <a href="/vendor/login" className="btn-primary mt-4">Vendor Login</a>
            </div>

            <div className="card">
              <p className="card-label">For Delivery Partners</p>
              <h3 className="card-title">Driver Portal</h3>
              <p>Accept deliveries, track earnings, manage your schedule.</p>
              <a href="/driver/login" className="btn-primary mt-4">Driver Login</a>
            </div>

            <div className="card">
              <p className="card-label">For Creators & Affiliates</p>
              <h3 className="card-title">Creator Hub</h3>
              <p>Monetize your audience and track your commissions.</p>
              <a href="/creator/login" className="btn-primary mt-4">Creator Login</a>
            </div>

            <div className="card">
              <p className="card-label">For Service Providers</p>
              <h3 className="card-title">Handyman Portal</h3>
              <p>Receive job requests and manage your service area.</p>
              <a href="/handyman/login" className="btn-primary mt-4">Handyman Login</a>
            </div>

            <div className="card">
              <p className="card-label">For Field Agents</p>
              <h3 className="card-title">Agent Console</h3>
              <p>Coordinate onboarding and on-ground support tasks.</p>
              <a href="/agent/login" className="btn-primary mt-4">Agent Login</a>
            </div>

            <div className="card">
              <p className="card-label">For Logistics Teams</p>
              <h3 className="card-title">Dispatch Center</h3>
              <p>Oversee driver assignments and live delivery routing.</p>
              <a href="/dispatch/login" className="btn-primary mt-4">Dispatch Login</a>
            </div>

            <div className="card">
              <p className="card-label">For Finance</p>
              <h3 className="card-title">Ledger / Accounts</h3>
              <p>Review transactions, payouts, and financial reports.</p>
              <a href="/ledger/login" className="btn-primary mt-4">Ledger Login</a>
            </div>

            <div className="card">
              <p className="card-label">Platform Management</p>
              <h3 className="card-title">Admin Panel</h3>
              <p>Full platform oversight, user management, and configuration.</p>
              <a href="/admin/login" className="btn-primary mt-4">Admin Login</a>
            </div>
          </div>
        </section>

        <section className="section">
          <DestinationsSection />
        </section>

        <section className="section">
          <TripsSection />
        </section>

        <section className="section">
          <HotelsSection />
        </section>

        <section className="section">
          <RestaurantsSection />
        </section>

        <section className="section">
          <HandymenSection />
        </section>

        <section className="section">
          <NanniesSection />
        </section>

        <section className="section">
          <WalletSection />
        </section>

        <section className="section">
          <LogisticsSection />
        </section>

        <section className="section">
          <AgenciesSection />
        </section>

        <section className="section">
          <PartnersSection />
        </section>

        <section className="section">
          <CreatorsSection />
        </section>

        <section className="section">
          <OffersSection />
        </section>

        <section className="section">
          <ReviewsSection />
        </section>

        <section className="section">
          <PartnerWithUsSection />
        </section>

        <section className="section">
          <DownloadAppSection />
        </section>
      </main>

      <Footer />
      <ClientHomePage />
    </div>
  );
}
