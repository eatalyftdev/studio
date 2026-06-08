/**
 * One-time script: set Firebase custom claims (role) for all existing users.
 * Run once after the auth overhaul: npx ts-node --project tsconfig.json scripts/setAllClaims.ts
 */
import { initializeApp, cert, getApps } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import * as dotenv from 'dotenv'

dotenv.config({ path: '.env.local' })

if (!getApps().length) {
  initializeApp({
    credential: cert({
      projectId:   process.env.FIREBASE_PROJECT_ID!,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
      privateKey:  process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, '\n'),
    }),
  })
}

const auth = getAuth()

const userRoles: { email: string; role: string }[] = [
  { email: 'admin@eatalyft.cm',       role: 'admin'      },
  { email: 'superadmin@eatalyft.com', role: 'superadmin' },
  { email: 'garden@eatalyft.cm',      role: 'vendor'     },
  { email: 'njeiforbi@eatalyft.cm',   role: 'driver'     },
  { email: 'nation@eatalyft.cm',      role: 'driver'     },
  { email: 'vivi@eatalyft.cm',        role: 'agent'      },
  { email: 'rose@eatalyft.cm',        role: 'vendor'     },
  { email: 'hotel@eatalyft.cm',       role: 'vendor'     },
  // Add more users here before running
]

async function run() {
  console.log(`Setting claims for ${userRoles.length} users…\n`)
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
  console.log('\nDone.')
  process.exit(0)
}

run()
