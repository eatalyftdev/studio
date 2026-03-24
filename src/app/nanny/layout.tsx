import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Find a Nanny & Childcare in Cameroon',
  description: 'Connect with certified nannies and caregivers for reliable childcare in Bamenda and across Cameroon. Background-checked, trusted childcare with EataLyft Nanny.',
  keywords: ['nanny Cameroon', 'childcare Bamenda', 'babysitter Cameroon', 'EataLyft nanny', 'garde enfant Cameroun', 'nourrice Bamenda', 'childminder Cameroon', 'caregiver Bamenda'],
  alternates: { canonical: 'https://eatalyft.cm/nanny' },
  openGraph: {
    title: 'Find a Nanny & Childcare in Cameroon | EataLyft',
    description: 'Connect with certified nannies and caregivers for reliable childcare in Bamenda and across Cameroon.',
    url: 'https://eatalyft.cm/nanny',
    type: 'website',
  },
};

export default function NannyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
