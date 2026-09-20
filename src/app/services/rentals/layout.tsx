import { buildMetadata } from '@/lib/seo-config';

export const metadata = buildMetadata('services_rentals');

export default function ServicesRentalsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}