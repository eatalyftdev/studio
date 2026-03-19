/**
 * Shared email types and constants — safe to import from both client and server.
 * No Firebase Admin or server-only imports here.
 */

export type EmailSender =
  | 'verify'
  | 'promotions'
  | 'support'
  | 'eatapay'
  | 'noreply';

export type SenderRecord = {
  displayName: string;
  description: string;
  active: boolean;
};

export type SendersMap = Record<EmailSender, SenderRecord>;

export const DEFAULT_SENDERS: SendersMap = {
  noreply:    { displayName: 'EataLyft',            description: 'General transactional',   active: true },
  verify:     { displayName: 'EataLyft Verify',     description: 'Account verification',    active: true },
  promotions: { displayName: 'EataLyft Promotions', description: 'Marketing & campaigns',   active: true },
  support:    { displayName: 'EataLyft Support',    description: 'Support replies',          active: true },
  eatapay:    { displayName: 'EataPay',             description: 'Wallet & payment emails', active: true },
};

/**
 * Custom sender — an arbitrary full email address registered by the admin.
 * Stored in Firestore: system/settings/email/custom_senders → { entries: CustomSenderEntry[] }
 */
export type CustomSenderEntry = {
  id: string;
  displayName: string;
  email: string;
  description: string;
  active: boolean;
  createdAt?: string;
};
