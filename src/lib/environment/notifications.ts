type NotificationTarget = {
  userId?: string | null;
  recipient?: string | null;
};

function isStagingEnvironment(): boolean {
  return (process.env.EATALYFT_ENVIRONMENT || '').trim().toLowerCase() === 'staging';
}

function listEnv(name: string): Set<string> {
  return new Set(
    (process.env[name] || '')
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean),
  );
}

/**
 * Production notifications are unchanged. Staging notifications are denied by
 * default and require both an explicit enable flag and an allowlisted test user
 * or recipient. This protects real contacts copied from production snapshots.
 */
export function canSendExternalNotification(target: NotificationTarget = {}): boolean {
  if (!isStagingEnvironment()) return true;
  if (process.env.STAGING_EXTERNAL_NOTIFICATIONS_ENABLED !== 'true') return false;

  const userId = target.userId?.trim().toLowerCase();
  const recipient = target.recipient?.trim().toLowerCase();
  const allowedUsers = listEnv('STAGING_NOTIFICATION_USER_ALLOWLIST');
  const allowedRecipients = listEnv('STAGING_NOTIFICATION_RECIPIENT_ALLOWLIST');

  return Boolean(
    (userId && allowedUsers.has(userId)) ||
    (recipient && allowedRecipients.has(recipient)),
  );
}

/** FCM is separately gated and restricted to explicitly allowlisted test tokens. */
export function filterExternalPushTokens(tokens: string[]): string[] {
  if (!isStagingEnvironment()) return tokens;
  if (process.env.STAGING_FCM_ENABLED !== 'true') return [];
  const allowedTokens = listEnv('STAGING_FCM_TOKEN_ALLOWLIST');
  return tokens.filter((token) => allowedTokens.has(token.trim().toLowerCase()));
}
