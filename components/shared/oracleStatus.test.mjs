import test from 'node:test';
import assert from 'node:assert/strict';
import { estimatedProgress, isFresh, parseOracleJobs, shortDuration } from './oracleStatus.ts';

const at = Date.parse('2026-12-10T19:25:30Z');
const base = {
  job: 'full', state: 'running', observed_at: '2026-12-10T19:25:30Z',
  started_at: '2026-12-10T19:25:00Z', next_run_at: '2026-12-11T04:04:40Z',
  finished_at: '2026-12-09T04:05:10Z', last_result: 'success', expected_seconds: 75,
  release_tag: 'build-8', release_commit: 'e9a6ec7f2606f4038da76b10a236e28d535ad6b5',
  installed_at: '2026-12-10T19:16:00Z',
};
test('tells actual next run apart from estimated completion', () => {
  const { full } = parseOracleJobs([base]);
  assert.equal(full.nextRunAt, Date.parse(base.next_run_at));
  assert.deepEqual(estimatedProgress(full, at), { percent: 40, remaining: 45 });
  assert.equal(shortDuration((full.nextRunAt - at) / 1000), '8h 39m');
});
test('overdue work never shows 100% and stale rows never show live progress', () => {
  const { full } = parseOracleJobs([base]);
  assert.deepEqual(estimatedProgress(full, at + 50_000), { percent: 95, remaining: 0 });
  assert.equal(isFresh(full, at + 90_000), false);
  assert.equal(estimatedProgress(full, at + 90_000), null);
});
test('does not invent progress for queued work, missing samples, or invalid inputs', () => {
  assert.equal(estimatedProgress(parseOracleJobs([{ ...base, state: 'waiting' }]).full, at), null);
  const { full } = parseOracleJobs([{ ...base, expected_seconds: 0, next_run_at: 'n/a',
    release_tag: 'arbitrary', release_commit: 'untrusted', installed_at: 'yesterday' }]);
  assert.equal(estimatedProgress(full, at), null);
  assert.equal(full.nextRunAt, null);
  assert.equal(full.releaseTag, null);
  assert.equal(full.releaseCommit, null);
  assert.equal(full.installedAt, null);
  assert.deepEqual(parseOracleJobs(null), {});
  assert.deepEqual(parseOracleJobs([{ ...base, job: '__proto__' }]), {});
});
test('uses the newest observation of each known timer', () => {
  const { recent, full } = parseOracleJobs([base, { ...base, state: 'idle',
    observed_at: '2026-12-10T19:25:29Z' }, { ...base, job: 'recent', state: 'idle' }]);
  assert.equal(full.state, 'running');
  assert.equal(recent.state, 'idle');
});

test('uses measured event counts and rejects malformed counters', () => {
  const fields = { progress_phase: 'solving', events_attempted: 127, events_total: 638,
    events_solved: 122, events_skipped: 5 };
  assert.deepEqual(parseOracleJobs([{ ...base, ...fields }]).full.progress,
    { phase: 'solving', attempted: 127, total: 638, solved: 122, skipped: 5 });
  assert.equal(parseOracleJobs([{ ...base, ...fields, events_solved: 1 }]).full.progress, null);
  assert.equal(parseOracleJobs([{ ...base, ...fields, events_total: 99 }]).full.progress, null);
  assert.equal(parseOracleJobs([{ ...base, ...fields, progress_phase: '__proto__' }]).full.progress, null);
  assert.equal(parseOracleJobs([base]).full.progress, null);
});
