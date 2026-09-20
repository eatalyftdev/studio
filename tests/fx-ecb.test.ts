import assert from 'node:assert/strict';
import test from 'node:test';
import { parseEcbXml } from '../src/lib/fx/providers/ecb';

const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Cube>
  <Cube time='2026-09-18'>
    <Cube currency='USD' rate='1.0842'/>
    <Cube currency="GBP" rate="0.8451"/>
    <Cube currency='XAF' rate='655.957'/>
    <Cube currency='JPY' rate='162.34'/>
  </Cube>
</Cube>`;

test('parses single- and double-quoted Cube entries', () => {
  const rates = parseEcbXml(SAMPLE_XML);
  assert.equal(rates.USD, 1.0842);
  assert.equal(rates.GBP, 0.8451);
  assert.equal(rates.XAF, 655.957);
});

test('always includes the EUR pivot at 1', () => {
  assert.equal(parseEcbXml(SAMPLE_XML).EUR, 1);
  assert.equal(parseEcbXml('<nope/>').EUR, 1);
});

test('skips non-positive and non-numeric rates', () => {
  const rates = parseEcbXml(
    `<Cube currency='AAA' rate='0'/><Cube currency='BBB' rate='-5'/><Cube currency='CCC' rate='xyz'/>`,
  );
  assert.equal(rates.AAA, undefined);
  assert.equal(rates.BBB, undefined);
  assert.equal(rates.CCC, undefined);
});

test('returns only EUR for garbage payloads', () => {
  assert.deepEqual(parseEcbXml('not xml at all'), { EUR: 1 });
});
