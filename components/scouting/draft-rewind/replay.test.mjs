import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTimeline, changePick, discardFuturePicks, EMPTY_DRAFT, rankAt, replayCutoffs, undoPick } from './replay.ts';

const match = (matchNumber, postResultTime, team = 10, extras = {}) => ({
  matchNumber, postResultTime, tournamentLevel: 'QUALIFICATION',
  scoreRedFinal: 8, scoreBlueFinal: 0,
  teams: [
    { teamNumber: team, station: 'Red1' }, { teamNumber: 11, station: 'Red2' },
    { teamNumber: 12, station: 'Blue1' }, { teamNumber: 13, station: 'Blue2' },
  ], ...extras,
});
const time = (minute) => `2026-11-15T09:${String(minute).padStart(2, '0')}:00`;

test('cutoffs include only published results and hide archive revisions until evidenced', () => {
  const matches = buildTimeline([
    match(4, time(40), 99, { scoreRedFinal: 96 }),
    match(3, time(30), 30, { modifiedOn: time(40) }),
    match(2, time(20), 20), match(1, time(20)), match(5, null), match(6, time(40), 80, { tournamentLevel: 'PLAYOFF' }),
  ]);
  const cutoffs = replayCutoffs(matches);
  assert.deepEqual(cutoffs.map((c) => c.label), ['Q1, Q2', 'Q3', 'Q4']);
  assert.equal(rankAt(matches, -Infinity).ranked.length, 0);
  assert.equal(rankAt(matches, cutoffs[0].time).usedMatches, 2, 'a real zero score is still observed');
  const before = rankAt(matches, cutoffs[1].time);
  assert.equal(before.usedMatches, 2);
  assert.equal(before.ranked.some((r) => [30, 80, 99].includes(r.team)), false);
  assert.equal(rankAt(matches, cutoffs[2].time).ranked[0].team, 99);
});

test('pins never duplicate, cap at three, undo, and discard teams seen only in the future', () => {
  const all = new Set([9, 10, 11, 12]);
  const early = new Set([9, 10]);
  let d = changePick(EMPTY_DRAFT, 9, all);
  d = changePick(d, 10, all);
  d = changePick(d, 11, all);
  assert.equal(changePick(d, 12, all), d);
  assert.deepEqual(changePick(d, 10, all).picks, [9, 11]);
  assert.deepEqual(undoPick(d, all).picks, [9, 10]);
  d = discardFuturePicks(d, early);
  assert.deepEqual(d.picks, [9, 10]);
  assert.deepEqual(undoPick(d, early).picks, [9, 10]);
});
