import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Food Delivery in Bamenda, Cameroon',
  description: 'Order food from top restaurants and local kitchens in Bamenda with fast delivery to your door. Discover the best meals across Cameroon with EataLyft Food.',
  keywords: ['food delivery Bamenda', 'order food Cameroon', 'restaurant delivery Bamenda', 'EataLyft food', 'livraison nourriture Bamenda', 'meilleur restaurant Cameroun', 'food app Cameroon'],
  alternates: { canonical: 'https://eatalyft.cm/food' },
  openGraph: {
    title: 'Food Delivery in Bamenda, Cameroon | EataLyft',
    description: 'Order from top restaurants and local kitchens in Bamenda with fast delivery to your door.',
    url: 'https://eatalyft.cm/food',
    type: 'website',
  },
};

export default function FoodLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
