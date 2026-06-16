import { redirect } from 'next/navigation';

/**
 * Generic /login — redirects to the canonical customer login.
 * Canonical: /customer/login
 */
export default function GenericLoginPage() {
  redirect('/customer/login');
}
