# EataLyft Release, Branch and Environment Policy

**Status:** Owner-approved operating rule  
**Source of truth:** GitHub `main`  
**Applies to:** every developer, automation, coding agent and deployment operator

## 1. Non-negotiable source-of-truth rule

- `main` is the only long-lived source-of-truth branch for EataLyft.
- All approved implementation work must ultimately be committed to `main`.
- Agents must read this file and the root `AGENTS.md` before making repository changes.
- Agents must inspect the current `main` HEAD before editing. Do not assume a previous chat, local checkout, deployment or another agent's branch is current.
- Short-lived task branches may be created from the latest `main` for review. They are not independent development truths; merge approved work back to `main` through a pull request.
- Do not use a long-lived `staging` branch as a separate development line. The staging environment is a deployment target, not a Git branch.
- Never force-push, reset, rewrite or delete branch history as a shortcut to reconciliation. Preserve commits and review the complete diff first.

## 2. Required release path

```text
Approved task branch (short-lived)
             |
             v
       Pull request
             |
       CI / review gates
             |
             v
       GitHub main
             |
       Build once
       immutable artifact
             |
             v
       Automatic staging deployment
       staging.eatalyft.cm
             |
       Web + mobile + API + integration tests
             |
       Owner acceptance / release approval
             |
             v
       Manual promotion of the SAME artifact
       to production
       eatalyft.cm / app.eatalyft.cm
```

### Staging

- A change merged into `main` is eligible for the automated staging release pipeline.
- Build and package the application once from the exact `main` commit.
- Deploy that build artifact to the staging VPS.
- Record the source commit SHA, artifact identifier and checksum with the deployment.
- Run health checks and staging acceptance tests before considering the build releasable.
- Staging must use staging-specific application secrets and MariaDB credentials.

### Production

- Production deployment is always a separate, explicit, manual approval.
- Promote the exact artifact already tested on staging. Do not rebuild from source during production promotion.
- Record the production deployment against the same source commit and artifact checksum.
- No push, merge, tag or successful CI run may independently trigger production deployment.
- Production database migrations, DNS changes, Firebase production changes and service retirement require their own reviewed release steps and explicit owner approval.

## 3. Build and deployment ownership

- GitHub Actions is responsible for CI, building, packaging, artifact checksums and orchestrating deployments.
- SPanel is the VPS hosting/control panel. It must not independently poll GitHub, pull source and rebuild a different version for deployment.
- The VPS receives a versioned release artifact from the approved pipeline. Deployment should be atomic, retain the previous known-good release and provide a tested rollback path.
- Do not implement a deploy workflow until the staging deployment contract is verified: SSH host/port/user, exact staging path, Node/runtime version, build/start command, process manager, health URL, upload permissions, environment secrets and rollback procedure.
- Never invent server paths, PM2 process names, GitHub secret names or health endpoints.
- Vercel remains untouched as a rollback/fallback until staging on the VPS is working and accepted. Only then may Vercel project links, Git integration, deployment hooks and obsolete environment variables be retired in a separately verified change.
- Sentry remains part of the target observability setup. Preserve the required Sentry DSN and source-map upload configuration; do not delete Sentry settings while removing Vercel.

## 4. Environment and secret handling

- Never commit real `.env` files, service-account keys, API secrets, private keys, database passwords or provider credentials.
- Keep sanitized `.env.example` files as documentation only. Examples must use unmistakable placeholders and must not contain live connection strings or real secrets.
- Before removing Vercel, inventory environment variables in Vercel, GitHub Actions, the VPS/SPanel account and Expo/EAS. Classify each variable by web server, mobile build, staging, production, CI-only, observability or retired integration.
- Do not copy all Vercel variables blindly to the VPS. Transfer only variables required by the verified runtime and environment.
- Keep staging and production MariaDB credentials separate. Restrict database network access; do not expose MariaDB publicly for convenience.
- Keep Sentry enabled. Environment-specific Sentry projects or release/environment tags may be used, but staging errors must be distinguishable from production errors.

## 5. Firebase environment decision

The owner has requested one Firebase project and one shared Firestore database for **development and staging**, to reduce project-management overhead.

Until the environment-specific implementation is reviewed:
- Treat development and staging as sharing the same Firebase project/database, as requested.
- Separate their application data using explicit environment namespaces/paths and environment-aware server configuration; do not allow test data to be mistaken for live business data.
- Separate RTDB paths and Storage object prefixes by environment where those services are used.
- Firebase Authentication is project-wide; development and staging therefore share the same Auth user pool. Do not claim that separate Firestore paths isolate Auth.
- Do not let development/staging test notifications, payment callbacks or seed jobs target production users or production financial records.
- Production Firebase isolation has not been authorized or fully specified by this decision. Do not silently extend the development/staging sharing rule to production. Document the exact production boundary and obtain owner confirmation before production Firebase changes.

## 6. Agent checklist

Before starting:
1. Read `AGENTS.md`, this policy, `ARCHITECTURE.md` and the relevant domain specifications.
2. Fetch the latest `main` and inspect recent commits and working-tree status.
3. Identify the exact files and services affected; search all callers, jobs, webhooks and mobile clients.
4. Preserve current behavior unless the task explicitly changes it.
5. Do not make production changes or destructive data/resource changes without explicit approval.

Before finishing:
1. Run the relevant type checks, tests, build, security review and mobile checks.
2. Report commands actually run and their actual results; do not claim unrun tests passed.
3. State the exact commit/branch/PR and list changed files.
4. Document any remaining blockers and rollback implications.
5. Ensure the approved change is merged into `main`; do not leave the only copy of approved work on a task branch.

## 7. Current migration / cutover constraints

- MariaDB is intended to become authoritative for business records and the financial ledger.
- Firebase Auth, RTDB, FCM, Storage and Functions remain in scope where justified.
- Preserve PostgreSQL exports, schema and migration history until data migration and reconciliation are accepted.
- Payment functionality is retained. The approved target is a central EataLyft Payment Service with Maviance Smobilpay as the only active provider initially; provider retirement must preserve historical transaction references and late-callback handling.
- No production data migration, DNS cutover, Vercel retirement, provider deletion or production deployment is authorized merely by a code merge.
