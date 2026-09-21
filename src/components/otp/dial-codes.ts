'use client';

/** Shared dial map (server validates authoritatively via libphonenumber). */
export const DIAL_CODES: Array<{ cc: string; dial: string; name: string }> = [
  { cc: 'CM', dial: '237', name: 'Cameroon' },
  { cc: 'GA', dial: '241', name: 'Gabon' },
  { cc: 'GQ', dial: '240', name: 'Equatorial Guinea' },
  { cc: 'TD', dial: '235', name: 'Chad' },
  { cc: 'CF', dial: '236', name: 'Central African Republic' },
  { cc: 'CG', dial: '242', name: 'Congo' },
  { cc: 'NG', dial: '234', name: 'Nigeria' },
  { cc: 'SN', dial: '221', name: 'Senegal' },
  { cc: 'CI', dial: '225', name: "Côte d'Ivoire" },
  { cc: 'GH', dial: '233', name: 'Ghana' },
  { cc: 'BJ', dial: '229', name: 'Benin' },
  { cc: 'TG', dial: '228', name: 'Togo' },
  { cc: 'ML', dial: '223', name: 'Mali' },
  { cc: 'BF', dial: '226', name: 'Burkina Faso' },
  { cc: 'NE', dial: '227', name: 'Niger' },
  { cc: 'FR', dial: '33', name: 'France' },
  { cc: 'BE', dial: '32', name: 'Belgium' },
  { cc: 'DE', dial: '49', name: 'Germany' },
  { cc: 'GB', dial: '44', name: 'United Kingdom' },
  { cc: 'US', dial: '1', name: 'United States' },
  { cc: 'CA', dial: '1', name: 'Canada' },
  { cc: 'ZA', dial: '27', name: 'South Africa' },
  { cc: 'KE', dial: '254', name: 'Kenya' },
  { cc: 'AE', dial: '971', name: 'UAE' },
  { cc: 'SA', dial: '966', name: 'Saudi Arabia' },
  { cc: 'IN', dial: '91', name: 'India' },
  { cc: 'CN', dial: '86', name: 'China' },
];

export function dialFor(cc: string): string {
  return DIAL_CODES.find((d) => d.cc === cc)?.dial ?? '';
}
