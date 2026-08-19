import { CheckCircle2, Hammer, ShieldCheck, Sparkles, Wrench } from 'lucide-react';
import { ServiceOverview } from '@/components/services/service-overview';

export default function HandymanServiceOverview() {
  return <ServiceOverview
    eyebrow="Core home service"
    title="Handyman help"
    accentTitle="when you need it"
    description="Request trusted help for repairs and maintenance with clear service stages, verified professionals, and secure XAF settlement."
    heroImage="/images/services/handyman-repair.jpg"
    heroAlt="Handyman professional repairing a home fixture"
    accentClass="text-primary"
    heroOverlayClass="from-black via-black/80 to-primary/20"
    primaryLabel="Request a handyman"
    primaryHref="/handyman"
    secondaryLabel="Join as a professional"
    secondaryHref="/handyman/signup"
    features={[
      { title: 'Verified professionals', description: 'Partner profiles are reviewed before they serve customers through the network.', icon: ShieldCheck },
      { title: 'Clear service scope', description: 'Share what needs attention and confirm the work requested before it begins.', icon: CheckCircle2 },
      { title: 'Practical skills', description: 'Find support across plumbing, electrical, carpentry, painting, and maintenance.', icon: Wrench },
      { title: 'Quality confirmation', description: 'Keep updates clear and confirm completion before a request is closed.', icon: Hammer },
    ]}
    steps={[
      { number: '01', title: 'Describe the work', description: 'Choose a category, add the details, location, and preferred schedule.' },
      { number: '02', title: 'Assign a professional', description: 'Review the request and receive support from an available verified partner.' },
      { number: '03', title: 'Confirm the result', description: 'Complete the service, review the outcome, and settle through the supported flow.' },
    ]}
    partnerLabel="Home-service professionals"
    partnerText="Bring your repair and maintenance skills to customers who need dependable local support, with clear requests and transparent service stages."
    partnerHref="/handyman/signup"
    partnerCta="Join the handyman network"
  />;
}
