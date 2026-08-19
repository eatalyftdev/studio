import { Activity, Bus, Globe2, ShieldCheck, Ticket } from 'lucide-react';
import { ServiceOverview } from '@/components/services/service-overview';

export default function BusServiceOverview() {
  return <ServiceOverview
    eyebrow="Core travel service"
    title="Bus booking"
    accentTitle="made simple"
    description="Book inter-city travel across Cameroon with trusted bus agencies, clear departure details, digital tickets, and secure XAF payment."
    heroImage="/images/services/bus-booking.jpg"
    heroAlt="Inter-city bus ready for travel"
    accentClass="text-primary"
    heroOverlayClass="from-black via-black/80 to-primary/20"
    primaryLabel="Find a bus"
    primaryHref="/bus"
    secondaryLabel="Partner with us"
    secondaryHref="/agency"
    features={[
      { title: 'Clear departures', description: 'Review trip times, agencies, routes, and available seats before you book.', icon: Activity },
      { title: 'Digital ticket', description: 'Keep your booking details and boarding information in one simple flow.', icon: Ticket },
      { title: 'Trusted agencies', description: 'Travel with partner agencies reviewed through the EataLyft network.', icon: ShieldCheck },
      { title: 'Connected routes', description: 'Discover inter-city corridors across Cameroon and plan with confidence.', icon: Globe2 },
    ]}
    steps={[
      { number: '01', title: 'Choose your route', description: 'Select your origin, destination, date, agency, and available trip.' },
      { number: '02', title: 'Reserve your seat', description: 'Add passenger details and choose an available seat with clear seat states.' },
      { number: '03', title: 'Board with confidence', description: 'Pay through an available method and keep your digital ticket ready.' },
    ]}
    partnerLabel="Bus agencies"
    partnerText="List your routes, departures, seat inventory, and agency information so more customers can discover and book your service."
    partnerHref="/agency"
    partnerCta="Become a bus partner"
  />;
}
