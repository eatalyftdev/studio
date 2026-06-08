/**
 * One-time script: set custom claims (role) on Firebase users.
 *
 * Run with:
 *   npx ts-node --project tsconfig.json scripts/setFirebaseClaims.ts
 *
 * The `role` claim is what the middleware and useLogin hook read
 * from the decoded JWT to determine which dashboard to show.
 */
import { adminAuth } from '@/lib/firebase/admin'

const users = [
  { email: 'superadmin@eatalyft.cm', role: 'superadmin' },
  { email: 'admin@eatalyft.cm',      role: 'admin' },
  // Add all users with their roles:
  // { email: 'driver@example.com',  role: 'driver' },
  // { email: 'vendor@example.com',  role: 'vendor' },
]

async function setClaims() {
  for (const u of users) {
    try {
      const user = await adminAuth.getUserByEmail(u.email)
      await adminAuth.setCustomUserClaims(user.uid, { role: u.role })
      console.log(`✓  Set role=${u.role} for ${u.email}`)
    } catch (e: any) {
      console.error(`✗  Failed for ${u.email}:`, e.message)
    }
  }
  console.log('\nDone. Users must sign out and back in for claims to take effect.')
}

setClaims()
