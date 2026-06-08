/**
 * One-time script: set Firebase custom claims (role) for all existing users.
 * Run ONCE after the auth overhaul:
 *   npx ts-node --project tsconfig.json scripts/setAllClaims.ts
 *
 * Add every user email + role to the userRoles array below before running.
 */
import { initializeApp, cert } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import * as dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })

initializeApp({
  credential: cert({
    projectId:   process.env.FIREBASE_PROJECT_ID!,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
    privateKey:  process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n'),
  }),
})

const auth = getAuth()

const userRoles: { email: string; role: string }[] = [
  { email: 'superadmin@eatalyft.cm', role: 'superadmin' },
  { email: 'admin@eatalyft.cm',      role: 'admin'      },
  // Add all other users here
]

async function run() {
  for (const { email, role } of userRoles) {
    try {
      const user = await auth.getUserByEmail(email)
      const existing = user.customClaims ?? {}
      await auth.setCustomUserClaims(user.uid, { ...existing, role })
      console.log(`✅  ${email}  →  role: ${role}`)
    } catch (e: any) {
      console.error(`❌  ${email}  →  ${e.message}`)
    }
  }
  console.log('Done.')
  process.exit(0)
}

run()
