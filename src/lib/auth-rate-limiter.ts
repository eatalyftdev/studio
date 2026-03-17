const MAX_ATTEMPTS = 3;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

function getKey(identifier: string) {
  return `eatalyft_auth_${btoa(identifier.toLowerCase().trim())}`;
}

interface AttemptData {
  count: number;
  lockedUntil: number;
}

export function getAttemptData(identifier: string): AttemptData {
  try {
    const raw = localStorage.getItem(getKey(identifier));
    if (!raw) return { count: 0, lockedUntil: 0 };
    return JSON.parse(raw);
  } catch {
    return { count: 0, lockedUntil: 0 };
  }
}

export function isLockedOut(identifier: string): { locked: boolean; remainingMs: number } {
  const data = getAttemptData(identifier);
  if (data.lockedUntil && Date.now() < data.lockedUntil) {
    return { locked: true, remainingMs: data.lockedUntil - Date.now() };
  }
  return { locked: false, remainingMs: 0 };
}

export function recordFailedAttempt(identifier: string): { locked: boolean; attemptsLeft: number } {
  const data = getAttemptData(identifier);
  const newCount = data.count + 1;

  if (newCount >= MAX_ATTEMPTS) {
    const lockedUntil = Date.now() + LOCKOUT_MS;
    localStorage.setItem(getKey(identifier), JSON.stringify({ count: newCount, lockedUntil }));
    return { locked: true, attemptsLeft: 0 };
  }

  localStorage.setItem(getKey(identifier), JSON.stringify({ count: newCount, lockedUntil: 0 }));
  return { locked: false, attemptsLeft: MAX_ATTEMPTS - newCount };
}

export function resetAttempts(identifier: string): void {
  localStorage.removeItem(getKey(identifier));
}

export function formatRemainingTime(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export { MAX_ATTEMPTS, LOCKOUT_MS };
