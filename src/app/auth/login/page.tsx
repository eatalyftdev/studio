import { redirect } from 'next/navigation'

// /auth/login is deprecated — each role has its own login page.
// Customers go to /login, admins bookmark /admin/login directly.
export default function AuthLoginRedirect() {
  redirect('/login')
}
