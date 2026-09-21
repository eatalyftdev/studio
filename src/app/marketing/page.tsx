import { Nav } from '@/components/marketing/nav';
import { HeroSection as Hero } from '@/components/marketing/hero';
import { LiveStats } from '@/components/marketing/live-stats';
import { CTA, Footer, Quotes, Services, Steps } from '@/components/marketing/sections';

export default function MarketingPage() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <LiveStats />
        <Services />
        <Steps />
        <Quotes />
        <CTA />
      </main>
      <Footer />
    </>
  );
}
