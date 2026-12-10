'use client';

/**
 * Shared WhatsApp-OTP signup flow (phone → OTP → profile → done).
 *
 * Single implementation used by `/user/signup` (canonical) — extracted from
 * the former root `/signup` page so both entry points render identical
 * behavior with zero copied logic. Server owns all state transitions
 * (`/api/auth/signup/{phone,verify,profile,complete}`); the client only
 * advances stages on successful responses, so an account is registered only
 * after OTP verification succeeds. Rate limiting (3 requests / 10 min, then
 * temporary block) is enforced server-side in `src/lib/otp/abuse.ts`.
 */
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { getDashboardForRole } from '@/lib/auth/role-config';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';
import { useTranslation } from '@/lib/i18n';
import { useToast } from '@/hooks/use-toast';
import { MotionButton } from '@/components/ui/motion-button';
import { PhoneStep, fmtCountdown } from '@/components/otp/PhoneStep';
import { OtpStep } from '@/components/otp/OtpStep';
import { ProfileStep, type ProfilePayload } from '@/components/otp/ProfileStep';

type Stage =
  | { name: 'phone' }
  | { name: 'otp'; phone: string; country: string; masked: string; cooldown: number }
  | { name: 'profile'; token: string; country: string }
  | { name: 'done' }
  | { name: 'blocked'; retryAfterSec: number };

export default function WhatsAppSignupFlow() {
  const router = useRouter();
  const { t } = useTranslation();
  const { toast } = useToast();
  const reduceMotion = useReducedMotion();
  const [stage, setStage] = React.useState<Stage>({ name: 'phone' });
  const [error, setError] = React.useState<string | null>(null);
  const [working, setWorking] = React.useState(false);
  const [tick, setTick] = React.useState(0);

  const blockedLeft = stage.name === 'blocked' ? Math.max(0, stage.retryAfterSec - tick) : 0;
  React.useEffect(() => {
    if (stage.name !== 'blocked') return;
    if (blockedLeft <= 0) {
      setStage({ name: 'phone' });
      return;
    }
    const timer = window.setTimeout(() => setTick((x) => x + 1), 1000);
    return () => window.clearTimeout(timer);
  }, [stage, blockedLeft]);

  const submitProfile = async (token: string, payload: ProfilePayload) => {
    setWorking(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/signup/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, ...payload }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.message || j.error || 'Profile failed.');
      // Advance immediately to activation (no extra screen — flow stays short).
      const act = await fetch('/api/auth/signup/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signupToken: j.signupToken, platform: 'web' }),
      });
      const aj = await act.json().catch(() => ({}));
      if (!act.ok) throw new Error(aj.message || aj.error || 'Activation failed.');
      setStage({ name: 'done' });
      window.setTimeout(() => router.replace('/user/dashboard'), 1600);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setWorking(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-1.5" aria-hidden="true">
        {['phone', 'otp', 'profile'].map((s, i) => {
          const order = ['phone', 'otp', 'profile'];
          const cur = stage.name === 'done' ? 3 : stage.name === 'blocked' ? 1 : order.indexOf(stage.name);
          return <span key={s} className={`h-1.5 flex-1 rounded-full ${i <= cur ? 'bg-brand' : 'bg-muted'}`} />;
        })}
      </div>

      <div className="mt-6">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={stage.name}
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            {stage.name === 'phone' && (
              <PhoneStep
                onSent={(s) => {
                  toast({ variant: 'success' as any, title: 'Verification code sent', description: 'Check your WhatsApp messages for your 6-digit code.' });
                  toast({ variant: 'success' as any, title: 'Verification code sent', description: 'Check your WhatsApp messages for your 6-digit code.' });
                  setTick(0);
                  setStage({ name: 'otp', phone: s.phone, country: s.country, masked: s.masked, cooldown: s.retryAfterSec });
                }}
              />
            )}
            {stage.name === 'otp' && (
              <OtpStep
                phone={stage.phone}
                country={stage.country}
                masked={stage.masked}
                cooldownSec={stage.cooldown}
                onBlocked={(retryAfterSec) => {
                  setTick(0);
                  setStage({ name: 'blocked', retryAfterSec });
                }}
                onVerified={async(token, loginHint) => {
                  if (loginHint) {
                    setWorking(true);
                    setError(null);
                    try {
                      const response=await fetch('/api/auth/otp/login',{
                        method:'POST',headers:{'Content-Type':'application/json'},
                        body:JSON.stringify({signupToken:token,platform:'web'}),
                      });
                      const data=await response.json().catch(()=>({}));
                      if(!response.ok)throw new Error(data.message||data.error||'Could not sign in.');
                      setStage({name:'done'});
                      window.setTimeout(()=>router.replace(getDashboardForRole(data.role||'customer')),900);
                    } catch(error) {
                      setError(error instanceof Error?error.message:String(error));
                    } finally {
                      setWorking(false);
                    }
                    return;
                  }
                  setStage({ name: 'profile', token, country: stage.country });
                }}
              />
            )}
            {stage.name === 'profile' && (
              <ProfileStep
                country={stage.country}
                onDone={(payload) => submitProfile(stage.token, payload)}
              />
            )}
            {stage.name === 'blocked' && (
              <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-center">
                <p className="font-semibold">{t('otp_blocked')}</p>
                <p className="mt-2 text-3xl font-semibold tabular-nums">{fmtCountdown(blockedLeft)}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t('otp_blocked_sub')}</p>
              </div>
            )}
            {stage.name === 'done' && (
              <div className="rounded-3xl border border-success/30 bg-success/10 p-8 text-center">
                <CheckCircle2 size={48} className="mx-auto text-success" aria-hidden="true" />
                <p className="mt-3 text-xl font-semibold">{t('otp_welcome')}</p>
                <p className="mt-1 text-sm text-muted-foreground">{t('otp_redirecting')}</p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {error && <p role="alert" className="mt-3 text-sm font-semibold text-destructive">{error}</p>}
      {working && stage.name === 'profile' && (
        <div className="mt-3 flex justify-center">
          <MotionButton variant="ghost" loading>
            {t('otp_creating')}
          </MotionButton>
        </div>
      )}
    </>
  );
}
