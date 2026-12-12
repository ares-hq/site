import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeScoutEventCode, parseScoutSheetParams } from './scoutSheetParams.ts';

const parse = (...args) => parseScoutSheetParams(...args, [2025, 2026], 2026);

test('decodes the public Shanghai qualifier link and handles a missing team', () => {
  assert.deepEqual(parse(' cnshq2 ', '2026', '19666'), {
    kind: 'valid', code: 'CNSHQ2', year: 2026, teamNumber: '19666',
  });
  assert.deepEqual(parse('CNSHQ2', undefined, undefined), {
    kind: 'valid', code: 'CNSHQ2', year: 2026, teamNumber: '',
  });
});

test('blocks malformed or ambiguous event and season values; ignores an invalid optional team', () => {
  for (const bad of ['../CNSHQ2', 'CNSHQ2?x=1', '中国赛事', '', 'A'.repeat(41)]) {
    assert.equal(normalizeScoutEventCode(bad), null);
    assert.deepEqual(parse(bad, '2026', undefined), { kind: 'invalid' });
  }
  assert.deepEqual(parse(['CNSHQ2', 'CNSHQ1'], '2026', undefined), { kind: 'invalid' });
  assert.deepEqual(parse('CNSHQ2', '2026junk', undefined), { kind: 'invalid' });
  assert.deepEqual(parse('CNSHQ2', '2025', '--3'), {
    kind: 'valid', code: 'CNSHQ2', year: 2025, teamNumber: '',
  });
  assert.deepEqual(parse(undefined, undefined, undefined), { kind: 'none' });
});
