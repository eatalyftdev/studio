import { redirect } from 'next/navigation';

/**
 * Legacy customer signup URL — permanently redirected to the canonical path.
 * Canonical: /customer/signup
 */
export default function LegacyUserSignupPage() {
  redirect('/customer/signup');
}
