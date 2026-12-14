export function getApiBaseUrl(): string {
  const configured = (process.env.EXPO_PUBLIC_API_URL || '').trim();
  if (configured && configured.startsWith('https://')) {
    return configured.replace(/\/+$/, '');
  }
  return 'https://eatalyft.cm';
}

export function getApiCandidates(): string[] {
  return [getApiBaseUrl()];
}