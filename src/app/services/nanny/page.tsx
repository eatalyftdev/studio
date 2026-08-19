import { Baby, CheckCircle2, HeartHandshake, ShieldCheck, Sparkles } from 'lucide-react';
import { ServiceOverview } from '@/components/services/service-overview';

export default function NannyServiceOverview() {
  return <ServiceOverview
    eyebrow="Core home service"
    title="Nanny & care"
    accentTitle="for your family"
    description="Find dependable nanny and home-care support with partner verification, clear request stages, and a service flow designed around family confidence."
    heroImage="/images/services/nanny-care.jpg"
    heroAlt="Care professional supporting a family at home"
    accentClass="text-primary"
    heroOverlayClass="from-black via-black/80 to-primary/20"
    primaryLabel="Explore care services"
    primaryHref="/nanny"
    secondaryLabel="Join as a care partner"
    secondaryHref="/nanny/signup"
    features={[
      { title: 'Verified care partners', description: 'Dependable professionals are reviewed through the EataLyft partner network.', icon: ShieldCheck },
      { title: 'Family-first requests', description: 'Share the care type, schedule, location, and household context clearly.', icon: Baby },
      { title: 'Home support', description: 'Find support for childcare, routines, cleaning, and everyday household needs.', icon: Sparkles },
      { title: 'Customer confirmation', description: 'Keep the request status visible and confirm the service when it is complete.', icon: CheckCircle2 },
    ]}
    steps={[
      { number: '01', title: 'Share what you need', description: 'Choose the care type, schedule, location, and details that matter to your family.' },
      { number: '02', title: 'Connect with support', description: 'Review the request and coordinate with a verified care partner.' },
      { number: '03', title: 'Confirm the service', description: 'Keep updates clear and close the request after the family is satisfied.' },
    ]}
    partnerLabel="Care partners"
    partnerText="Join a focused home-support network that values trust, clear communication, and dependable care for families across Cameroon."
    partnerHref="/nanny/signup"
    partnerCta="Join the care network"
  />;
}
