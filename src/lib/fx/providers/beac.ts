/**
 * EataLyft FX — BEAC Peg Provider
 *
 * Fixed CFA pegs. Always ready, never market-driven — this is the engine's
 * guaranteed fallback so XAF/XOF pricing survives any provider outage:
 *   1 EUR = 655.957 XAF = 655.957 XOF,  1 XAF = 1 XOF
 */
import type { FxProvider, FxPivotRates } from '../types';

export const BEAC_PEG_EUR_XAF = 655.957;
export const BEAC_PEG_EUR_XOF = 655.957;

export const beacPegProvider: FxProvider = {
  id: 'beac_peg',
  label: 'BEAC fixed pegs (EUR–XAF/XOF)',
  ready: () => true,
  async fetchPivotRates(pivot: string): Promise<FxPivotRates> {
    if (pivot !== 'EUR') {
      throw new Error(`BEAC peg provider only supports the EUR pivot (got ${pivot})`);
    }
    return {
      rates: { EUR: 1, XAF: BEAC_PEG_EUR_XAF, XOF: BEAC_PEG_EUR_XOF },
      fetchedAt: new Date().toISOString(),
    };
  },
};
