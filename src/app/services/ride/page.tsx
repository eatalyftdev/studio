import { redirect } from 'next/navigation';

/**
 * /services/ride → redirects to the unified ride booking page at /ride.
 * The old marketing overview page has been consolidated into the booking flow.
 */
export default function RideServicePage() {
  redirect('/ride');
}
