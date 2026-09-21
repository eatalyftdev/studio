/**
 * @eatalyft/i18n — EN/FR dictionaries for mobile (runtime-agnostic).
 * Web PWA keeps src/locales/*.json; keys here mirror the kyc_* and shared set
 * and extend to hotels/listings/security. Missing key → English fallback.
 */
export type Locale = 'en' | 'fr';

type Dict = Record<string, string>;

const en: Dict = {
  // Shell / common
  retry: 'Retry',
  cancel: 'Cancel',
  confirm: 'Confirm',
  save: 'Save',
  delete: 'Delete',
  loading: 'Loading…',
  empty: 'Nothing here yet.',
  offline: 'You are offline. Retry when connected.',
  // Currency / FX
  fx_selector: 'Currency',
  fx_detected: 'Detected',
  fx_quote_expires: 'Quote expires in',
  fx_live: 'Live rates',
  fx_estimate: 'Estimate',
  // KYC
  kyc_title: 'Eatalyft Identity Verification',
  kyc_sub: 'One secure check unlocks higher limits, transfers and payouts.',
  kyc_start: 'Start verification',
  kyc_retry: 'Retry verification',
  kyc_open_browser: 'Opening secure check…',
  kyc_polling: 'Waiting for the decision…',
  kyc_verified: 'Identity verified',
  kyc_rejected: 'Verification declined',
  kyc_review: 'Under review',
  kyc_pending: 'Verification in progress',
  kyc_expired: 'Session expired',
  kyc_tier_locked: 'Requires identity tier {tier}',
  kyc_cta: 'Verify now',
  // Security
  sec_pin_title: 'Transaction PIN',
  sec_pin_wrong: 'Wrong PIN, try again.',
  sec_biometric: 'Use biometrics',
  sec_jailbreak: 'This device looks rooted or jailbroken. Some features are limited.',
  sec_screenshot: 'Screenshots blocked on this screen.',
  sec_sessions: 'Signed-in devices',
  sec_revoke: 'Sign out everywhere',
  // Account
  account_delete_t: 'Delete account',
  account_delete_s: 'Your account will be deactivated immediately. You will not be able to sign in.',
  account_delete_confirm: 'Yes, delete my account',
  account_deleted: 'Account deleted',
  // Hotels
  hotel_search: 'Search stays',
  hotel_guests: 'Guests',
  hotel_rooms: 'Rooms',
  hotel_book: 'Book now',
  hotel_trips: 'My Trips',
  hotel_cancel: 'Cancel booking',
  hotel_review: 'Write a review',
  // Listings / realtor
  listing_create: 'New listing',
  listing_draft_saved: 'Draft saved',
  listing_submit: 'Submit for review',
  listing_publish_locked: 'Verify your identity to publish listings',
  lead_inbox: 'Inquiries',
};

const fr: Dict = {
  retry: 'Réessayer',
  cancel: 'Annuler',
  confirm: 'Confirmer',
  save: 'Enregistrer',
  delete: 'Supprimer',
  loading: 'Chargement…',
  empty: 'Rien ici pour le moment.',
  offline: 'Hors ligne. Réessayez une fois connecté.',
  fx_selector: 'Devise',
  fx_detected: 'Détectée',
  fx_quote_expires: 'Devis expire dans',
  fx_live: 'Taux en direct',
  fx_estimate: 'Estimation',
  kyc_title: "Vérification d'Identité Eatalyft",
  kyc_sub: 'Un contrôle sécurisé débloque limites, transferts et retraits.',
  kyc_start: 'Commencer la vérification',
  kyc_retry: 'Réessayer',
  kyc_open_browser: 'Ouverture du contrôle…',
  kyc_polling: 'Décision en attente…',
  kyc_verified: 'Identité vérifiée',
  kyc_rejected: 'Vérification refusée',
  kyc_review: 'En cours d\u2019examen',
  kyc_pending: 'Vérification en cours',
  kyc_expired: 'Session expirée',
  kyc_tier_locked: 'Exige le niveau {tier}',
  kyc_cta: 'Vérifier maintenant',
  sec_pin_title: 'Code PIN',
  sec_pin_wrong: 'Code incorrect.',
  sec_biometric: 'Utiliser la biométrie',
  sec_jailbreak: 'Appareil rooté ou jailbreaké. Fonctions limitées.',
  sec_screenshot: 'Captures bloquées sur cet écran.',
  sec_sessions: 'Appareils connectés',
  sec_revoke: 'Déconnecter partout',
  account_delete_t: 'Supprimer le compte',
  account_delete_s: 'Votre compte sera désactivé aussitôt. Connexion impossible ensuite.',
  account_delete_confirm: 'Oui, supprimer mon compte',
  account_deleted: 'Compte supprimé',
  hotel_search: 'Rechercher un séjour',
  hotel_guests: 'Voyageurs',
  hotel_rooms: 'Chambres',
  hotel_book: 'Réserver',
  hotel_trips: 'Mes Voyages',
  hotel_cancel: 'Annuler la réservation',
  hotel_review: 'Laisser un avis',
  listing_create: 'Nouvelle annonce',
  listing_draft_saved: 'Brouillon enregistré',
  listing_submit: 'Soumettre pour examen',
  listing_publish_locked: 'Vérifiez votre identité pour publier',
  lead_inbox: 'Demandes',
};

const DICTS: Record<Locale, Dict> = { en, fr };

export function translate(locale: Locale, key: string, vars?: Record<string, string | number>): string {
  const hit = DICTS[locale]?.[key] ?? en[key] ?? key;
  if (!vars) return hit;
  return Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, String(v)), hit);
}

export function allKeys(): string[] {
  return Object.keys(en);
}

/** Keys present in EN but missing in FR (CI gate for parity). */
export function missingFrKeys(): string[] {
  return Object.keys(en).filter((k) => !(k in fr));
}
