/**
 * mobile/shared/locale.ts — EN/FR for Phase-2+ screens (Phase 6).
 * Persisted choice (AsyncStorage), device-locale default via
 * expo-localization when installed, English fallback always.
 * Legacy screens keep their hardcoded strings; all NEW screens use t().
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export type Locale = 'en' | 'fr';

const LS_LOCALE = 'eatalyft.locale';

type Dict = Record<string, string>;

const en: Dict = {
  back: 'Back',
  close: 'Close',
  cancel: 'Cancel',
  retry: 'Retry',
  search: 'Search',
  loading: 'Loading…',
  done: 'Done',
  // KYC
  kyc_title: 'Eatalyft Identity Verification',
  kyc_sub: 'One secure check unlocks higher limits, transfers and payouts.',
  kyc_start: 'Start verification',
  kyc_retry: 'Retry verification',
  kyc_continue: 'Continue verification',
  kyc_verified: 'Identity verified',
  kyc_rejected: 'Verification declined',
  kyc_pending: 'Verification in progress',
  kyc_review: 'Under review',
  kyc_expired: 'Session expired',
  kyc_tier: 'Tier',
  // Wallet / convert / send
  convert_title: 'Convert',
  convert_from: 'From',
  convert_to: 'To',
  convert_amount: 'Amount',
  convert_quote: 'Get quote',
  convert_quoting: 'Quoting…',
  convert_confirm: 'Confirm',
  convert_confirming: 'Converting…',
  convert_expired: 'Expired — get a new quote',
  convert_expires: 'Expires in',
  send_title: 'Send money',
  send_recipient: 'Recipient user ID',
  send_amount: 'Amount (XAF)',
  send_note: 'Note (optional)',
  send_cta: 'Send',
  send_sending: 'Sending…',
  send_sent: 'Sent',
  // Currency
  currency_title: 'Currency',
  // Delete
  del_title: 'Delete account',
  del_sub: 'Your profile will be deactivated immediately and sign-in blocked. Your wallet ledger and history are preserved for compliance.',
  del_reason: 'Reason (optional)',
  del_confirm_label: 'Type DELETE to confirm',
  del_cta: 'Yes, delete my account',
  del_deleting: 'Deleting…',
  del_done_t: 'Account deleted',
  del_done_s: 'Your account has been deactivated. You will not be able to sign in.',
  del_back: 'Back to sign in',
  // Listings / hotels
  homes_title: 'Homes & Rentals',
  inquiry: 'Send inquiry',
  inquiry_msg: 'Message the realtor',
  inquiry_sent: 'Sent',
  stays_title: 'Stays',
  stays_search: 'Search',
  stays_searching: 'Searching…',
  stays_book: 'Book & pay with EataPay',
  stays_booking: 'Booking…',
  stays_trips: 'My Trips',
  stays_confirmed: 'Confirmed',
  otp_country: 'Country',
  otp_phone: 'Phone number',
  otp_send_code: 'Send code',
  otp_sent_to: 'WhatsApp code sent to',
  otp_code: 'Verification code',
  otp_verify: 'Verify',
  otp_resend: 'Resend code',
  otp_resend_in: 'Resend in',
  otp_blocked: 'Temporarily blocked',
  otp_fullname: 'Full name',
  otp_city: 'City',
  otp_create_account: 'Create my account',
  otp_welcome: 'Welcome to EataLyft!',
};

const fr: Dict = {
  back: 'Retour',
  close: 'Fermer',
  cancel: 'Annuler',
  retry: 'Réessayer',
  search: 'Rechercher',
  loading: 'Chargement…',
  done: 'Terminé',
  kyc_title: "Vérification d'Identité Eatalyft",
  kyc_sub: 'Un contrôle sécurisé débloque limites, transferts et retraits.',
  kyc_start: 'Commencer la vérification',
  kyc_retry: 'Réessayer',
  kyc_continue: 'Continuer la vérification',
  kyc_verified: 'Identité vérifiée',
  kyc_rejected: 'Vérification refusée',
  kyc_pending: 'Vérification en cours',
  kyc_review: 'En cours d’examen',
  kyc_expired: 'Session expirée',
  kyc_tier: 'Niveau',
  convert_title: 'Convertir',
  convert_from: 'De',
  convert_to: 'Vers',
  convert_amount: 'Montant',
  convert_quote: 'Obtenir un devis',
  convert_quoting: 'Devis en cours…',
  convert_confirm: 'Confirmer',
  convert_confirming: 'Conversion…',
  convert_expired: 'Expiré — nouveau devis',
  convert_expires: 'Expire dans',
  send_title: "Envoyer de l'argent",
  send_recipient: 'ID du destinataire',
  send_amount: 'Montant (XAF)',
  send_note: 'Note (optionnel)',
  send_cta: 'Envoyer',
  send_sending: 'Envoi…',
  send_sent: 'Envoyé',
  currency_title: 'Devise',
  del_title: 'Supprimer le compte',
  del_sub: 'Votre profil sera désactivé aussitôt et la connexion bloquée. Grand livre et historique conservés.',
  del_reason: 'Motif (optionnel)',
  del_confirm_label: 'Tapez DELETE pour confirmer',
  del_cta: 'Oui, supprimer mon compte',
  del_deleting: 'Suppression…',
  del_done_t: 'Compte supprimé',
  del_done_s: 'Votre compte est désactivé. Connexion impossible.',
  del_back: 'Retour à la connexion',
  homes_title: 'Logements',
  inquiry: 'Envoyer la demande',
  inquiry_msg: "Message à l'agent",
  inquiry_sent: 'Envoyé',
  stays_title: 'Séjours',
  stays_search: 'Rechercher',
  stays_searching: 'Recherche…',
  stays_book: 'Réserver avec EataPay',
  stays_booking: 'Réservation…',
  stays_trips: 'Mes Voyages',
  stays_confirmed: 'Confirmé',
  otp_country: 'Pays',
  otp_phone: 'Numéro de téléphone',
  otp_send_code: 'Envoyer le code',
  otp_sent_to: 'Code WhatsApp envoyé au',
  otp_code: 'Code de vérification',
  otp_verify: 'Vérifier',
  otp_resend: 'Renvoyer le code',
  otp_resend_in: 'Renvoi dans',
  otp_blocked: 'Bloqué temporairement',
  otp_fullname: 'Nom complet',
  otp_city: 'Ville',
  otp_create_account: 'Créer mon compte',
  otp_welcome: 'Bienvenue sur EataLyft !',
};

function detectLocale(): Locale {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports, global-require
    const Loc = require('expo-localization') as { getLocales?: () => Array<{ languageCode?: string }> };
    const code = Loc?.getLocales?.()?.[0]?.languageCode ?? 'en';
    return code.toLowerCase().startsWith('fr') ? 'fr' : 'en';
  } catch {
    return 'en';
  }
}

interface LocaleState {
  locale: Locale;
  init: () => Promise<void>;
  setLocale: (l: Locale) => Promise<void>;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

export const useLocaleStore = create<LocaleState>((set, get) => ({
  locale: 'en',
  init: async () => {
    try {
      const saved = await AsyncStorage.getItem(LS_LOCALE);
      set({ locale: saved === 'fr' || saved === 'en' ? saved : detectLocale() });
    } catch {
      set({ locale: detectLocale() });
    }
  },
  setLocale: async (locale) => {
    set({ locale });
    try {
      await AsyncStorage.setItem(LS_LOCALE, locale);
    } catch {
      // ignore
    }
  },
  t: (key, vars) => {
    const { locale } = get();
    const hit = (locale === 'fr' ? fr[key] : undefined) ?? en[key] ?? key;
    if (!vars) return hit;
    return Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), hit);
  },
}));

/** Keys present in EN but missing in FR (parity CI). */
export function missingFrKeys(): string[] {
  return Object.keys(en).filter((k) => !(k in fr));
}
