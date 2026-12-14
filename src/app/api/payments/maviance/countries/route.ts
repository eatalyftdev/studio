import { NextResponse } from 'next/server';
import { MAVIANCE_COUNTRIES, getMavianceCountries, MavianceOperatorConfig } from '@/lib/payments/maviance';

/**
 * GET /api/payments/maviance/countries
 * Returns supported countries, operators, limits, and fee rules for Maviance Smobilpay.
 */
export async function GET() {
  try {
    const response = await getMavianceCountries();
    
    // Format response for public API (exclude sensitive config)
    const countries = Object.entries(MAVIANCE_COUNTRIES)
      .filter(([, config]) => config.enabled)
      .map(([code, config]) => ({
        code,
        name: config.name,
        currency: config.currency,
        dialCode: config.dialCode,
        flag: config.flag,
        operators: Object.entries(config.operators).map(([opCode, opConfig]: [string, MavianceOperatorConfig]) => ({
          code: opCode,
          name: opConfig.name,
          minAmountMinor: opConfig.minAmountMinor,
          maxAmountMinor: opConfig.maxAmountMinor,
          feeRate: opConfig.feeRate,
          feeDisplay: `${(opConfig.feeRate * 100).toFixed(1)}%`,
          minAmountDisplay: `${(opConfig.minAmountMinor / 100).toLocaleString()} ${config.currency}`,
          maxAmountDisplay: `${(opConfig.maxAmountMinor / 100).toLocaleString()} ${config.currency}`,
        })),
        minAmountMinor: config.minAmountMinor,
        maxAmountMinor: config.maxAmountMinor,
        feeRate: config.feeRate,
        feeDisplay: `${(config.feeRate * 100).toFixed(1)}%`,
      }));
    
    return NextResponse.json({
      countries,
      defaultCountry: 'CM',
      baseCurrency: 'XAF',
    });
  } catch (error) {
    console.error('[maviance/countries] Error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch supported countries' },
      { status: 500 }
    );
  }
}