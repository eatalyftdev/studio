export const GAMES_REWARDS_ENABLED = false;

export const GAMES_SAFETY_RULES = [
  'No cash-in or cash-out mechanics.',
  'No wagering, paid chance, or transferable monetary value.',
  'Rewards may be points, streaks, discount codes, or service credits only after policy approval.',
  'Every points change must reference an auditable service event.',
] as const;

export function assertNonMonetaryReward(type: string): void {
  if (/cash|withdraw|payout|wager|bet|money/i.test(type)) {
    throw new Error('Games rewards must remain non-monetary and non-wagering.');
  }
}
