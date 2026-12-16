import type { Metadata } from 'next'
import SiteNav from '@/components/marketing/site-nav'
import HeroSection from '@/components/marketing/hero'
import TrustMarquee from '@/components/marketing/trust-marquee'
import ServicesBento from '@/components/marketing/services-bento'
import HowItWorks from '@/components/marketing/how-it-works'
import RateCalculator from '@/components/marketing/rate-calculator'
import { GiftCardsSection } from '@/components/landing/GiftCardsSection'
import TravelWidget from '@/components/marketing/travel-widget'
import { TravelDeals } from '@/components/marketing/travel-deals'
import { TopCities } from '@/components/marketing/top-cities'
import PromoCodesSection from '@/components/marketing/promo-codes'
import SecurityCounters from '@/components/marketing/security-counters'
import Testimonials from '@/components/marketing/testimonials'
import FaqSection from '@/components/marketing/faq'
import CtaSection from '@/components/marketing/cta'
import SiteFooter from '@/components/marketing/site-footer'
import ClientHomePage from '@/components/sections/ClientHomePage'

export const metadata: Metadata = {
  title: {
    absolute: "EataLyft – Cameroon's Super App for Rides, Food & More",
  },
  description:
    'Book buses, find hotel stays, request home services, coordinate Agent fulfillment, and pay securely in XAF — all in one Cameroon super app.',
  keywords: ['bus booking Cameroon', 'hotel booking Cameroon', 'handyman Bamenda', 'nanny care Cameroon', 'Agent fulfillment Cameroon', 'EataPay XAF', 'EataLyft'],
  alternates: { canonical: 'https://eatalyft.cm' },
  openGraph: {
    title: "EataLyft – Cameroon's Super App for Rides, Food & More",
    description: 'Book buses, find hotel stays, request home services, coordinate Agent fulfillment, and pay securely in XAF across Cameroon.',
    url: 'https://eatalyft.cm',
    type: 'website',
    siteName: 'EataLyft',
    locale: 'en_CM',
    alternateLocale: ['fr_CM'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EataLyft – Cameroon Super App for Rides, Food & More',
    description: 'Book buses, hotels, home services, Agent fulfillment, and pay securely in XAF — all in one app.',
    creator: '@eatalyft',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
}

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteNav />
      <main className="flex-1">
        <HeroSection />
        <TrustMarquee />
        <ServicesBento />
        <HowItWorks />
        <RateCalculator />
        <GiftCardsSection />
        <TravelWidget />
        <TravelDeals />
        <TopCities />
        <PromoCodesSection />
        <SecurityCounters />
        <Testimonials />
        <FaqSection />
        <CtaSection />
      </main>
      <SiteFooter />
      <ClientHomePage />
    </div>
  )
}