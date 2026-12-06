import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPostedEventResult } from './event-results-state.ts';
const match = { tournamentLevel:'QUALIFICATION', scoreRedFinal:0, scoreBlueFinal:0 };
test('excludes unposted scoreboard placeholders and preserves a real posted 0–0', () => {
  assert.equal(isPostedEventResult(match), false);
  assert.equal(isPostedEventResult({...match, postResultTime:'0001-01-01T00:00:00'}), false);
  assert.equal(isPostedEventResult({...match, postResultTime:'2026-12-06T13:00:00'}), true);
});
test('requires complete scores and ignores practice', () => {
  const m = {...match, postResultTime:'2026-12-06T13:00:00'};
  assert.equal(isPostedEventResult({...m, scoreBlueFinal:null}), false);
  assert.equal(isPostedEventResult({...m, tournamentLevel:'PRACTICE'}), false);
});
