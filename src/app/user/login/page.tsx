import { redirect } from 'next/navigation';

/**
 * Legacy customer login URL — permanently redirected to the canonical path.
 * Canonical: /customer/login
 */
export default function LegacyUserLoginPage() {
  redirect('/customer/login');
}
