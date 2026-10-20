const FIREBASE_ERRORS: Record<string, { en: string; fr: string }> = {
  'auth/user-not-found': {
    en: 'No account found with this email.',
    fr: 'Aucun compte ne correspond à cette adresse e-mail.',
  },
  'auth/wrong-password': {
    en: 'Incorrect password.',
    fr: 'Mot de passe incorrect.',
  },
  'auth/invalid-credential': {
    en: 'Invalid email or password.',
    fr: 'Adresse e-mail ou mot de passe invalide.',
  },
  'auth/invalid-email': {
    en: 'Enter a valid email address.',
    fr: 'Saisissez une adresse e-mail valide.',
  },
  'auth/too-many-requests': {
    en: 'Too many attempts. Try again in a few minutes.',
    fr: 'Trop de tentatives. Réessayez dans quelques minutes.',
  },
  'auth/user-disabled': {
    en: 'This account is suspended. Contact support.',
    fr: 'Ce compte est suspendu. Contactez le support.',
  },
  'auth/network-request-failed': {
    en: 'Network error. Check your connection and try again.',
    fr: 'Erreur réseau. Vérifiez votre connexion et réessayez.',
  },
  'auth/email-already-in-use': {
    en: 'An account already exists for this email.',
    fr: 'Un compte existe déjà avec cette adresse e-mail.',
  },
  'auth/weak-password': {
    en: 'Choose a stronger password.',
    fr: 'Choisissez un mot de passe plus robuste.',
  },
};

const GENERIC = {
  en: 'Something went wrong. Please try again.',
  fr: 'Une erreur est survenue. Réessayez dans un instant.',
};

const NETWORK = {
  en: 'Network error. Check your connection and try again.',
  fr: 'Erreur réseau. Vérifiez votre connexion et réessayez.',
};

const RATE_LIMIT = {
  en: 'Too many attempts. Try again in a few minutes.',
  fr: 'Trop de tentatives. Réessayez dans quelques minutes.',
};

const EMAIL_EXISTS = {
  en: 'An account already exists for this email. Sign in instead.',
  fr: 'Un compte existe déjà avec cette adresse e-mail. Connectez-vous.',
};

const INVALID_TOKEN = {
  en: 'This verification has expired. Request a new code.',
  fr: 'Cette vérification a expiré. Demandez un nouveau code.',
};

const ADMIN_CODE = {
  en: 'That admin access code is not valid.',
  fr: 'Ce code d’accès administrateur n’est pas valide.',
};

export function firebaseAuthError(code: string | undefined, fr: boolean): string {
  const entry = FIREBASE_ERRORS[code ?? ''];
  if (entry) return fr ? entry.fr : entry.en;
  return fr ? GENERIC.fr : GENERIC.en;
}

export function authApiError(message: string | undefined, fr: boolean, status?: number): string {
  if (status === 429) return fr ? RATE_LIMIT.fr : RATE_LIMIT.en;
  if (status && status >= 500) return fr ? GENERIC.fr : GENERIC.en;

  const value = (message ?? '').toLowerCase();
  if (!value) return fr ? GENERIC.fr : GENERIC.en;
  if (/already exists|email-already/.test(value)) return fr ? EMAIL_EXISTS.fr : EMAIL_EXISTS.en;
  if (/invalid role|admin access code/.test(value)) return fr ? ADMIN_CODE.fr : ADMIN_CODE.en;
  if (/verification token|invalid or expired|expired/.test(value)) return fr ? INVALID_TOKEN.fr : INVALID_TOKEN.en;
  if (/network|fetch failed|load failed|failed to fetch/.test(value)) return fr ? NETWORK.fr : NETWORK.en;
  if (/too many|rate limit/.test(value)) return fr ? RATE_LIMIT.fr : RATE_LIMIT.en;
  return fr ? GENERIC.fr : GENERIC.en;
}

export function isNetworkError(message: string | undefined): boolean {
  return /network|fetch failed|load failed|failed to fetch/i.test(message ?? '');
}
