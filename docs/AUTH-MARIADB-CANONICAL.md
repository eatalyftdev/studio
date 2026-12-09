# Authentication, Registration and RBAC — Canonical Architecture

## Single identity and authorization authority

EataLyft has one authoritative identity and application-authorization model:

- Firebase Authentication establishes and verifies the user's identity.
- MariaDB `users`, `user_roles`, `roles`, `permissions`, `role_permissions` and `user_sessions` are authoritative for application profiles, roles, permissions and sessions.
- Firebase custom claims are compatibility hints only. They are not the source of authorization decisions.
- Firestore is not used to create, update or authorize migrated customer profiles, roles, permissions or wallet records.

There are two session transports for different client types, not two competing user databases:

1. **Web session:** the browser signs in with Firebase Authentication and exchanges the Firebase ID token at `POST /api/auth/session`. The server verifies the identity, resolves the MariaDB user and roles, and issues the HTTP-only web session cookie consumed by `src/middleware.ts`.
2. **Bearer-token API session:** `/api/v2/auth/*` provides the access/refresh token contract for API clients that need bearer tokens. It uses the same Firebase identity and MariaDB user/session/role records. It must not introduce a second Firestore role or profile authority.

The customer web login form uses the web-session transport. Protected web routes must not depend on browser local-storage role claims.

## Registration

Customer registration preserves the WhatsApp OTP experience:

1. The client requests an OTP through the server-side OTP flow.
2. OTP challenges, attempt limits and signup state are stored in MariaDB.
3. OTP delivery uses the configured WhatsApp provider.
4. After successful OTP verification, the server creates or verifies the Firebase Authentication identity.
5. The customer profile and role assignment are created in MariaDB.
6. The server creates the authenticated web session and returns the intended customer destination.

The OTP flow must not write signup sessions or customer profiles to Supabase or Firestore. Repeated completion requests must be idempotent and must not create duplicate users or roles.

## Redirect contract

- Guest → `/user/signup`: remain on registration.
- Guest → `/user/login`: remain on login.
- Signed-in customer → login or registration: redirect to the customer dashboard.
- Signed-in non-customer → a customer-only page: redirect to the dashboard allowed for that role or return forbidden.
- Guest → protected dashboard: redirect to login with a validated same-origin return path.
- Expired or invalid session: clear the stale cookie and send the visitor to login.
- Logout: revoke the MariaDB session and clear the web session cookie.

The canonical route policy is in `src/lib/route-policy.ts`; middleware is in `src/middleware.ts`. Do not create a second root-level middleware file.

## RBAC

The admin interface uses MariaDB-backed APIs:

- `GET /api/admin/users`: list users and their effective role assignments.
- `GET /api/admin/roles`: list system/custom roles and available permissions.
- `POST /api/admin/roles`: create a custom role with selected permissions.
- `PATCH /api/admin/users/{uid}/role`: assign or change a role.
- `PATCH /api/admin/roles/{roleId}`: update a custom role's permissions.

The server checks the caller's effective MariaDB permissions on every mutation. Hiding a button or navigation item is not authorization.

Security rules:

- `super_admin` is the only role that can assign privileged admin roles or grant high-risk permissions such as `admins.manage` and `roles.manage`.
- Admins with `roles.assign` may assign roles they are authorized to assign.
- Custom roles are returned by the roles API and are available in user provisioning and assignment.
- System roles are protected from unsafe edits.
- Role changes revoke affected MariaDB sessions so a stale session cannot retain old privileges.
- Permission changes take effect through MariaDB authorization checks; Firebase custom claims are not relied on for immediate access control.

The permission catalogue and initial role assignments are seeded by migrations 003 and 004. Fee management uses `fees.read` and `fees.manage`.

## Super-admin provisioning

`scripts/seed-superadmin.ts` creates/verifies the Firebase Authentication identity and provisions the MariaDB profile and `super_admin` role assignment. It must not create Firestore user documents or use a Firestore role as authority.

Provisioning requires the configured server-side seed credentials. Never print or commit the password, Firebase private key or service-account JSON.

## Verification gates

Before staging deployment, verify:

- Guest registration and login route behavior.
- Successful customer registration and session creation.
- Existing-user login and role-specific dashboard redirect.
- Invalid/expired session handling and logout.
- Customer, vendor, driver, agency and admin route isolation.
- MariaDB role assignment and custom-role creation.
- Permission grant/revoke behavior and session revocation.
- Super-admin provisioning.
- No auth/profile/role/signup write path to Supabase or Firestore.

Run `npm run typecheck`, `npm test`, and the production build in the approved Docker build environment. Do not deploy to production without explicit authorization.
