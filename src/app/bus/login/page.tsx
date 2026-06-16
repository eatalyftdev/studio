import { redirect } from 'next/navigation';

/**
 * Bus operators are agency managers — login via the agency portal.
 * Stations (sub-agents) login via /station/login.
 */
export default function BusLoginRedirect() {
  redirect('/agency/login');
}
