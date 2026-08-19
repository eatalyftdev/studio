import { CheckCircle2, ClipboardList, PackageCheck, Send, ShieldCheck } from 'lucide-react';
import { ServiceOverview } from '@/components/services/service-overview';

export default function AgentFulfillmentServiceOverview() {
  return <ServiceOverview
    eyebrow="Agent fulfillment"
    title="Request and"
    accentTitle="fulfill with clarity"
    description="Use the Agent network for delivery, shopping, and everyday requests through a request → assign → fulfill → confirm flow without driver-style live GPS matching."
    heroImage="/images/services/agent-delivery.jpg"
    heroAlt="Parcel prepared for Agent fulfillment"
    accentClass="text-primary"
    heroOverlayClass="from-black via-black/80 to-primary/20"
    primaryLabel="Start an Agent request"
    primaryHref="/agent/requests"
    secondaryLabel="Explore Agent shopping"
    secondaryHref="/shop"
    features={[
      { title: 'Clear request brief', description: 'Describe what you need, where it should go, and the preferred timing.', icon: ClipboardList },
      { title: 'Agent assignment', description: 'An available Agent accepts the request and coordinates the fulfillment steps.', icon: Send },
      { title: 'Proof and confirmation', description: 'Keep handoff details visible and confirm completion when the request is done.', icon: CheckCircle2 },
      { title: 'Trusted custody', description: 'Use clear status updates and supported payment flows for each request.', icon: ShieldCheck },
    ]}
    steps={[
      { number: '01', title: 'Create the request', description: 'Add the items, destination, contact details, and any special instructions.' },
      { number: '02', title: 'Assign an Agent', description: 'Review the request as it moves from assignment to active fulfillment.' },
      { number: '03', title: 'Confirm delivery', description: 'Review proof, confirm handoff, and keep the receipt in your service history.' },
    ]}
    partnerLabel="Agent network"
    partnerText="Join the Agent fulfillment network to help customers with delivery, shopping, and practical requests through a clear, accountable workflow."
    partnerHref="/agent/signup"
    partnerCta="Join as an Agent"
  />;
}
