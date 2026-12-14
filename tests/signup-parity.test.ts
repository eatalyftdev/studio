import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';

/**
 * Signup parity gate (open decision §1.1).
 *
 * `/user/signup` must deliver the WhatsApp OTP flow (OTP first, then details,
 * registered only after OTP succeeds, 3 sends / 10 min then block) — the same
 * behavior the root `/signup` page has always served. The older Firebase-OTP
 * path (`UserOtpSignupForm`, details-first) may only be retired once this file
 * proves the WhatsApp flow holds every invariant below. Deleting the Firebase
 * form while any assertion here fails reintroduces unthrottled signup.
 */

const root = resolve(import.meta.dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

test('both signup entries render the same shared WhatsApp flow', () => {
  // /user/signup is the canonical page; the root /signup alias 308s to it
  // (next.config.js) so there is exactly one implementation to keep in sync.
  const src = read('src/app/user/signup/page.tsx');
  assert.match(src, /WhatsAppSignupFlow/, '/user/signup must render the shared flow');
  assert.doesNotMatch(src, /UserOtpSignupForm/, '/user/signup must not use the Firebase-OTP form');
});

test('OTP precedes details: stage order is phone -> otp -> profile -> done', () => {
  const src = read('src/components/auth/WhatsAppSignupFlow.tsx');
  const phone = src.indexOf("name: 'phone'");
  const otp = src.indexOf("name: 'otp'");
  const profile = src.indexOf("name: 'profile'");
  const done = src.indexOf("name: 'done'");
  for (const [name, idx] of [['phone', phone], ['otp', otp], ['profile', profile], ['done', done]] as const) {
    assert.ok(idx !== -1, `stage '${name}' missing from the flow`);
  }
  assert.ok(phone < otp && otp < profile && profile < done, 'stages must advance phone -> otp -> profile -> done');
});

test('registration happens only after OTP verification (verified token required)', () => {
  const src = read('src/components/auth/WhatsAppSignupFlow.tsx');
  // Profile submission requires the verified token from onVerified; activation
  // requires the signupToken minted by /profile. Neither fires without the other.
  assert.match(src, /onVerified=\{(?:async\s*)?\(token, loginHint\)/, 'OTP step must gate on the verified token');
  assert.match(src, /body: JSON\.stringify\(\{ token, \.\.\.payload \}\)/, 'profile submit must carry the verified token');
  assert.match(src, /signupToken: j\.signupToken/, 'activation must carry the profile-minted signupToken');
});

test('rate limit is 3 sends per 10 minutes, then block', () => {
  const src = read('src/lib/otp/config.ts');
  assert.match(src, /maxSends10m:\s*3/, 'default send cap must be 3 per 10-minute window');
  const flow = read('src/components/auth/WhatsAppSignupFlow.tsx');
  assert.match(flow, /blocked/, 'the flow must render a blocked stage when the server says so');
});

test('WhatsApp signup API contract is intact (phone/verify/profile/complete)', () => {
  for (const route of ['phone', 'verify', 'profile', 'complete']) {
    assert.ok(
      existsSync(join(root, 'src/app/api/auth/signup', route, 'route.ts')),
      `missing API route: /api/auth/signup/${route}`,
    );
  }
});

test('retired Firebase-OTP form is referenced nowhere', () => {
  // UserOtpSignupForm.tsx itself may still sit on disk until the follow-up
  // cleanup, but no page may render it — otherwise two signup implementations
  // ship at once and parity is a lie. Pure-Node walk so this passes on
  // Windows CI too (no `|| true` shell-isms).
  const { readdirSync, statSync } = require('node:fs') as typeof import('node:fs');
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.tsx$/.test(entry) && full.includes(`${join(root, 'src', 'app')}`)) {
        if (readFileSync(full, 'utf8').includes('UserOtpSignupForm')) {
          offenders.push(full.slice(root.length + 1));
        }
      }
    }
  };
  walk(join(root, 'src', 'app'));
  assert.deepEqual(offenders, [], `pages still rendering the retired form:\n${offenders.join('\n')}`);
});
