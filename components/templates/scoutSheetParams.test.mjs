import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeScoutEventCode, parseScoutSheetParams } from './scoutSheetParams.ts';

const parse = (...args) => parseScoutSheetParams(...args, [2025, 2026], 2026);

test('decodes a public event link and handles a missing team', () => {
  assert.deepEqual(parse(' usaztuq ', '2026', '14584'), {
    kind: 'valid', code: 'USAZTUQ', year: 2026, teamNumber: '14584',
  });
  assert.deepEqual(parse('USAZTUQ', undefined, undefined), {
    kind: 'valid', code: 'USAZTUQ', year: 2026, teamNumber: '',
  });
});

test('blocks malformed or ambiguous event and season values; ignores an invalid optional team', () => {
  for (const bad of ['../USAZTUQ', 'USAZTUQ?x=1', '中国赛事', '', 'A'.repeat(41)]) {
    assert.equal(normalizeScoutEventCode(bad), null);
    assert.deepEqual(parse(bad, '2026', undefined), { kind: 'invalid' });
  }
  assert.deepEqual(parse(['USAZTUQ', 'USAZQ1'], '2026', undefined), { kind: 'invalid' });
  assert.deepEqual(parse('USAZTUQ', '2026junk', undefined), { kind: 'invalid' });
  assert.deepEqual(parse('USAZTUQ', '2025', '--3'), {
    kind: 'valid', code: 'USAZTUQ', year: 2025, teamNumber: '',
  });
  assert.deepEqual(parse(undefined, undefined, undefined), { kind: 'none' });
});
