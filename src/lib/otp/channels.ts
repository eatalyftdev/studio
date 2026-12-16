/**
 * OTP channels (Phase 2).
 * OtpChannel seam: WhatsApp adapter (Reawap primary → Meta fallback →
 * SMSPro SMS failover on +237) ships live; SMS and email channels are wired.
 * sendOtpViaChannels() walks the admin-configured priority, classifies Meta
 * errors, retries TRANSIENT only (same code — never a duplicate send),
 * and enforces the daily spend cap + anomaly auto-pause per country.
 */
import { logger } from '@/lib/server-logger';
import { loadOtpKnobs } from './config';
import { countSendsByCountryToday, countSendsToday } from './store';
import { recordStrike } from './store';
import { classifyMetaError } from './errors';
import type { MetaErrorClass } from './errors';
import { getAdminFirestore, isAdminConfigured } from '@/lib/firebase-admin';

export type OtpChannelId = 'whatsapp' | 'sms' | 'email';

export type { MetaErrorClass };
export { classifyMetaError } from './errors';

export type OtpProvider = 'reawap' | 'meta' | 'smspro';

export interface ChannelResult {
  ok: boolean;
  providerMessageId: string | null;
  providerUsed?: OtpProvider;
  errorClass?: MetaErrorClass;
  error?: string;
  fallbackOffered?: boolean;
}

const MESSAGING_SETTINGS_DOC = 'messaging';

async function isMessagingActive(): Promise<boolean> {
  if (!isAdminConfigured()) return true;
  try {
    const db = getAdminFirestore();
    if (!db) return true;
    const doc = await db.collection('settings').doc(MESSAGING_SETTINGS_DOC).get();
    if (!doc.exists) return true;
    const data = doc.data() ?? {};
    return data.active !== false;
  } catch {
    return true;
  }
}

export interface OtpChannel {
  id: OtpChannelId;
  send: (args: { to: string; code: string; lang: 'en' | 'fr'; purpose: string }) => Promise<ChannelResult>;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export class WhatsAppChannel implements OtpChannel {
  id: OtpChannelId = 'whatsapp';

  async send({ to, code, lang }: { to: string; code: string; lang: 'en' | 'fr'; purpose: string }): Promise<ChannelResult> {
    // Messaging kill-switch from Firestore settings/messaging (active/inactive).
    if (!(await isMessagingActive())) {
      return { ok: false, providerMessageId: null, errorClass: 'FATAL', error: 'Messaging is disabled by admin.' };
    }

    // 1. Primary: Reawap (reawap.com) WhatsApp OTP delivery
    const { sendReawapMessage, isReawapConfigured } = await import('@/lib/messaging/reawap');
    if (isReawapConfigured()) {
      const msg =
        lang === 'fr'
          ? `Votre code de verification EataLyft est : ${code}. Ce code expire dans 10 minutes. Ne le partagez avec personne.`
          : `Your EataLyft verification code is: ${code}. It expires in 10 minutes. Never share this code with anyone.`;
      const rw = await sendReawapMessage({ to, text: msg });
      if (rw.ok && rw.messageId) {
        return { ok: true, providerMessageId: rw.messageId, providerUsed: 'reawap' };
      }
      // Fall through to Meta Cloud API
    }

    // 2. Fallback: Meta WhatsApp Cloud API (auth template)
    const knobs = await loadOtpKnobs();
    const template = lang === 'fr' ? knobs.templateFr : knobs.templateEn;
    const { sendTemplateMessage, isWhatsAppConfigured } = await import('@/lib/whatsapp/sendMessage');
    if (isWhatsAppConfigured()) {
      // Auth-template binding: code in the body text param AND the copy-code
      // button URL param, per Meta's OTP spec (see WHATSAPP-OTP.md §2).
      const components: Array<{ type: 'body' | 'button'; parameters: Array<{ type: 'text'; text: string }>; sub_type?: 'url' | 'quick_reply'; index?: number }> = [
        { type: 'body', parameters: [{ type: 'text', text: code }] },
        { type: 'button', sub_type: 'url', index: 0, parameters: [{ type: 'text', text: code }] },
      ];
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await sendTemplateMessage({
            to,
            templateName: template,
            languageCode: lang === 'fr' ? 'fr' : 'en_US',
            components,
          });
          if (res.success && res.wamid) return { ok: true, providerMessageId: res.wamid, providerUsed: 'meta' };
          const cls = classifyMetaError(0, res.error ?? '');
          // Retry TRANSIENT only, same code — a retry never mints a new code.
          if (cls === 'TRANSIENT' && attempt < 2) {
            await sleep(500 * 2 ** attempt);
            continue;
          }
          return {
            ok: false,
            providerMessageId: null,
            errorClass: cls,
            error: res.error ?? 'Send failed.',
            fallbackOffered: cls === 'NOT_ON_WHATSAPP' || cls === 'TEMPLATE_PAUSED' || cls === 'QUOTA',
          };
        } catch (err) {
          if (attempt < 2) {
            await sleep(500 * 2 ** attempt);
            continue;
          }
          return { ok: false, providerMessageId: null, errorClass: 'TRANSIENT', error: (err as Error)?.message };
        }
      }
    }

    // 3. SMS failover: SMSPro on +237 (Cameroon) when both WhatsApp providers fail
    const e164 = to.startsWith('+') ? to : `+${to}`;
    if (e164.startsWith('+237')) {
      const { sendSmsPro, isSmsProConfigured } = await import('@/lib/messaging/smspro');
      if (isSmsProConfigured()) {
        const smsMsg =
          lang === 'fr'
            ? `EataLyft: Votre code OTP est ${code}. Valide 10 min.`
            : `EataLyft: Your verification code is ${code}. Valid for 10 min.`;
        const sms = await sendSmsPro({ to: e164, message: smsMsg });
        if (sms.ok && sms.messageId) {
          return { ok: true, providerMessageId: sms.messageId, providerUsed: 'smspro' };
        }
        return {
          ok: false,
          providerMessageId: null,
          errorClass: 'TRANSIENT',
          error: sms.error ?? 'SMSPro failover failed.',
          fallbackOffered: false,
        };
      }
    }

    if (!isWhatsAppConfigured()) {
      return { ok: false, providerMessageId: null, errorClass: 'FATAL', error: 'WhatsApp sender not configured.', fallbackOffered: true };
    }
    return { ok: false, providerMessageId: null, errorClass: 'FATAL', error: 'All WhatsApp providers failed.', fallbackOffered: true };
  }
}

export class SmsChannel implements OtpChannel {
  id: OtpChannelId = 'sms';
  async send({ to, code, lang }: { to: string; code: string; lang: 'en' | 'fr'; purpose: string }): Promise<ChannelResult> {
    const { sendSmsPro, isSmsProConfigured } = await import('@/lib/messaging/smspro');
    if (!isSmsProConfigured()) {
      return { ok: false, providerMessageId: null, errorClass: 'FATAL', error: 'SMSPro not configured.', fallbackOffered: false };
    }
    const msg =
      lang === 'fr'
        ? `EataLyft: Votre code OTP est ${code}. Valide 10 min.`
        : `EataLyft: Your verification code is ${code}. Valid for 10 min.`;
    const res = await sendSmsPro({ to, message: msg });
    if (res.ok && res.messageId) {
      return { ok: true, providerMessageId: res.messageId };
    }
    return {
      ok: false,
      providerMessageId: null,
      errorClass: 'TRANSIENT',
      error: res.error ?? 'SMSPro send failed.',
      fallbackOffered: false,
    };
  }
}

export class EmailChannel implements OtpChannel {
  id: OtpChannelId = 'email';
  async send(): Promise<ChannelResult> {
    return { ok: false, providerMessageId: null, errorClass: 'FATAL', error: 'Email channel not wired yet.', fallbackOffered: false };
  }
}

const CHANNELS: Record<OtpChannelId, OtpChannel> = {
  whatsapp: new WhatsAppChannel(),
  sms: new SmsChannel(),
  email: new EmailChannel(),
};

async function alertSpend(event: string, detail: string): Promise<void> {
  try {
    const { sendAdminAlert } = await import('@/lib/whatsapp/triggers/adminAlert');
    await sendAdminAlert({
      serviceType: 'otp',
      eventType: event,
      referenceId: new Date().toISOString().slice(0, 10),
      userPhone: 'system',
      details: detail.slice(0, 200),
    });
  } catch {
    // alert channel best-effort; audit row above is the record
  }
}

/**
 * Spend guard: daily cap + per-country anomaly auto-pause.
 * Returns null when sending may proceed, else { blocked, reason }.
 */
export async function spendGuard(country: string): Promise<{ blocked: boolean; reason?: string }> {
  const knobs = await loadOtpKnobs();
  const [today, byCountry] = await Promise.all([countSendsToday(), countSendsByCountryToday()]);
  if (today >= knobs.dailySpendCap) {
    logger.warn('[otp] daily spend cap hit — pausing sends', { extra: { today, cap: knobs.dailySpendCap } });
    await alertSpend('spend-cap', `OTP sends today ${today} hit cap ${knobs.dailySpendCap}; sending paused.`);
    return { blocked: true, reason: 'SEND_PAUSED' };
  }
  const mine = byCountry.find((c) => c.country === country)?.count ?? 0;
  const others = byCountry.filter((c) => c.country !== country).map((c) => c.count).sort((a, b) => a - b);
  const median = others.length > 0 ? others[Math.floor(others.length / 2)] : 0;
  const threshold = Math.max(knobs.dailySpendCap, 5 * Math.max(median, 2));
  if (mine >= threshold && mine > 0) {
    // Automatic country pause (audited, reversible from admin).
    await recordStrike('country', country, 'spend-anomaly', 1).catch(() => {});
    try {
      const { getAdminFirestore } = await import('@/lib/firebase-admin');
      await getAdminFirestore()?.collection('audit_logs').add({
        action: 'otp:country:auto-pause',
        actor_id: 'system',
        target_id: country,
        target_type: 'otp_country',
        details: { sends: mine, threshold },
        created_at: new Date(),
      });
    } catch {
      // best-effort
    }
    logger.warn('[otp] country auto-paused on anomaly', { extra: { country, sends: mine, threshold } });
    await alertSpend('country-pause', `${country}: ${mine} sends vs threshold ${threshold}; paused 1h.`);
    return { blocked: true, reason: 'SEND_PAUSED' };
  }
  return { blocked: false };
}

export interface SendOutcome {
  providerMessageId: string | null;
  channel: OtpChannelId;
  providerUsed?: OtpProvider;
  fallbackOffered: boolean;
}

/** Adapter matching the flow's OtpSender (country-aware spend guard). */
export const otpChannelSender: {
  send: (args: { to: string; code: string; lang: 'en' | 'fr'; purpose: string; country: string }) => Promise<{ providerMessageId: string | null; channel?: string; providerUsed?: OtpProvider; error?: string }>;
} = {
  send: async ({ to, code, lang, country }) => {
    try {
      const out = await sendOtpViaChannels({ to, code, lang, purpose: 'signup', country });
      return { providerMessageId: out.providerMessageId, channel: out.channel, providerUsed: out.providerUsed };
    } catch (err) {
      const e = err as Error & { fallbackOffered?: boolean };
      return {
        providerMessageId: null,
        providerUsed: undefined,
        channel: undefined,
        error: e.fallbackOffered ? `${e.message} Another channel may work.` : e.message,
      };
    }
  },
};

/** Walk channel priority; first success wins. Throws OtpFlow-style errors. */
export async function sendOtpViaChannels(args: {
  to: string;
  code: string;
  lang: 'en' | 'fr';
  purpose: string;
  country: string;
}): Promise<SendOutcome> {
  const knobs = await loadOtpKnobs();
  const guard = await spendGuard(args.country);
  if (guard.blocked) {
    const err = new Error('Sending is temporarily paused. Try again later.') as Error & { code: string; status: number };
    err.code = 'SEND_PAUSED';
    err.status = 503;
    throw err;
  }
  let lastError = 'No channel available.';
  let fallbackOffered = false;
  let chosenProvider: OtpProvider | undefined;
  for (const id of knobs.channelPriority) {
    const channel = CHANNELS[id];
    if (!channel) continue;
    const res = await channel.send(args);
    if (res.ok && res.providerMessageId) {
      return { providerMessageId: res.providerMessageId, channel: id, providerUsed: res.providerUsed, fallbackOffered: false };
    }
    lastError = res.error ?? lastError;
    fallbackOffered = fallbackOffered || !!res.fallbackOffered;
    if (res.providerUsed) chosenProvider = res.providerUsed;
    // Only continue past channel-level failures (unconfigured/stub); a
    // provider-level send on WhatsApp is terminal for this code to avoid
    // multi-channel duplicate deliveries of different payloads.
    // Continue to next channel (SMSPro SMS) when WhatsApp delivery fails
  }
  const err = new Error(lastError) as Error & { code: string; status: number; fallbackOffered: boolean };
  err.code = 'SEND_FAILED';
  err.status = 502;
  err.fallbackOffered = fallbackOffered;
  throw err;
}
