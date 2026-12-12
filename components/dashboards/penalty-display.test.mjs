import test from 'node:test';
import assert from 'node:assert/strict';
import { displayPenaltyOpr } from './penalty-display.ts';

test('preserves reported zero and signed penalties, and rejects missing or malformed values', () => {
  assert.deepEqual([0, '0', -0.375, ' 10.25 ', '.5'].map(displayPenaltyOpr), [0, 0, -0.375, 10.25, 0.5]);
  for (const value of [null, undefined, '', 'N/A', '—', '10 - 12', '0x1', NaN, Infinity]) assert.equal(displayPenaltyOpr(value), null);
});
