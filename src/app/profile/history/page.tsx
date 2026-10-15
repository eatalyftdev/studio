import { redirect } from 'next/navigation';

/**
 * Single-hop redirect: the unified Activity page (/user/activity) is the one
 * ledger surface now (Transactions | Bookings | Notifications tabs). The old
 * bespoke terminal lives in git history. No duplicate pages.
 */
export default function ProfileHistoryRedirect() {
  redirect('/user/activity');
}
