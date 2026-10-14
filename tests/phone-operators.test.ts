import assert from 'node:assert/strict';
import test from 'node:test';
import { detectMomoOperator } from '../src/lib/phone-operators';

const cases: Array<[string, 'MTN' | 'ORANGE' | null]> = [
  // Itemised boundaries from the brief.
  ['649123456', 'ORANGE'], // 64x block
  ['650123456', 'MTN'],
  ['654123456', 'MTN'],
  ['655123456', 'ORANGE'],
  ['659123456', 'ORANGE'],
  ['669123456', null], // 66 = Nexttel
  ['670123456', 'MTN'],
  ['679123456', 'MTN'],
  ['680123456', 'MTN'],
  ['689123456', 'ORANGE'],
  ['690123456', 'ORANGE'],
  ['699123456', 'ORANGE'],
  // Extra edges.
  ['640123456', 'ORANGE'], // 64x block
  ['651000000', 'MTN'],
  ['656000000', 'ORANGE'],
  ['681000000', 'MTN'],
  ['687000000', 'ORANGE'],
  ['684123456', null], // Nexttel
  ['685123456', null], // Nexttel
  ['680000000', 'MTN'],
  ['68', null], // too short to decide
  ['620123456', null], // Camtel fixed
  ['240123456', null], // Camtel fixed
  ['700123456', null], // unknown — never hard-fail
  ['', null],
];

for (const [digits, expected] of cases) {
  test(`detect ${digits || '(empty)'} → ${expected ?? 'unknown'}`, () => {
    assert.equal(detectMomoOperator(digits), expected);
  });
}
