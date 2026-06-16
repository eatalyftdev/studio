import { redirect } from 'next/navigation';

/**
 * Deprecated driver registration path — redirects to canonical driver signup.
 */
export default function DeprecatedDriverRegisterPage() {
  redirect('/driver/signup');
}
