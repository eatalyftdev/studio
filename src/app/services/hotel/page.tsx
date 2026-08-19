import { BedDouble, CalendarCheck, MapPin, ShieldCheck } from 'lucide-react';
import { ServiceOverview } from '@/components/services/service-overview';

export default function HotelServiceOverview() {
  return <ServiceOverview
    eyebrow="Core travel service"
    title="Hotel stays"
    accentTitle="made easy"
    description="Find comfortable stays, review trusted properties, and pay securely in XAF through EataPay for local and inter-city travel."
    heroImage="/images/services/hotel-stay.jpg"
    heroAlt="Comfortable hotel room prepared for a guest"
    accentClass="text-primary"
    heroOverlayClass="from-black via-black/80 to-primary/20"
    primaryLabel="Explore hotel stays"
    primaryHref="/hotels"
    secondaryLabel="List your property"
    secondaryHref="/signup/hotel"
    features={[
      { title: 'Find the right stay', description: 'Explore available properties, locations, rooms, and amenities for your plans.', icon: MapPin },
      { title: 'Clear booking details', description: 'Review dates, guests, room information, and the final amount before approval.', icon: CalendarCheck },
      { title: 'Trusted properties', description: 'Choose from properties reviewed through the EataLyft partner network.', icon: ShieldCheck },
      { title: 'Secure XAF payment', description: 'Pay through EataPay and supported local payment methods where available.', icon: BedDouble },
    ]}
    steps={[
      { number: '01', title: 'Search your destination', description: 'Filter by town, category, dates, and the type of stay you need.' },
      { number: '02', title: 'Review the property', description: 'Compare details, room information, policies, and total booking cost.' },
      { number: '03', title: 'Confirm your stay', description: 'Choose an available payment method and receive your booking record.' },
    ]}
    partnerLabel="Hotel partners"
    partnerText="Bring your rooms and hospitality services to a focused booking network built for clear discovery, trusted support, and secure settlement."
    partnerHref="/signup/hotel"
    partnerCta="Become a hotel partner"
  />;
}
