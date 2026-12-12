import { Platform } from 'react-native';

export function getApiCandidates(): string[] {
  const configured = (process.env.EXPO_PUBLIC_API_URL || '').trim();
  const list: string[] = [];
  if (Platform.OS === 'web') {
    list.push('http://localhost:3000');
  } else if (configured) {
    list.push(configured);
  } else {
    list.push('http://192.168.29.83:3000');
  }
  if (!list.includes('https://eatalyft.cm')) {
    list.push('https://eatalyft.cm');
  }
  return list;
}

export function getApiBaseUrl(): string {
  return getApiCandidates()[0];
}