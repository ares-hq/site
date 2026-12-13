import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

const resolver = registerHooks({ resolve(spec, context, next) {
  const needsExtension = /(?:publishedSchedule|event-results-state)$/.test(spec);
  return next(needsExtension ? spec + '.ts' : spec, context);
} });
const { playoffQualSample, averagePlayoffQual } = await import('./region-playoff-path.ts');
resolver.deregister();

const match = (level, number, red, blue, scoreRedFinal, scoreBlueFinal, posted = true) => ({
  tournamentLevel: level,
  matchNumber: number,
  teams: [...red.map((teamNumber, i) => ({ teamNumber, station: 'Red' + (i + 1) })),
    ...blue.map((teamNumber, i) => ({ teamNumber, station: 'Blue' + (i + 1) }))],
  scoreRedFinal, scoreBlueFinal,
  ...(posted ? { postResultTime: '2026-12-12T12:00:00' } : {}),
});
const rank = (teamNumber, wins, matchesCounted) => ({ teamNumber, wins, matchesCounted });
const quals = [
  match('QUALIFICATION', 1, [14584, 2], [3, 4], 80, 0),
  match('QUALIFICATION', 2, [14584, 3], [2, 4], 50, 80),
];
const playoffs = [match('PLAYOFF', 1, [14584, 3], [2, 4], 120, 72)];
const ranks = [rank(14584, 1, 2), rank(3, 0, 2), rank(2, 2, 2), rank(4, 1, 2)];

test('uses posted qualification alliance scores, official wins, and appeared playoff teams only', () => {
  const scores = playoffQualSample({ matches: [
    ...quals, ...playoffs,
    match('PRACTICE', 1, [14584, 2], [3, 4], 999, 999),
    match('PLAYOFF', 2, [5, 6], [7, 8], 0, 0, false),
  ] }, { rankings: [...ranks, rank(5, 6, 6)] });
  assert.deepEqual(scores, [{ wins: 1, counted: 2, score: 65 }, { wins: 2, counted: 2, score: 80 }, { wins: 0, counted: 2, score: 25 }, { wins: 1, counted: 2, score: 40 }]);
  assert.deepEqual(averagePlayoffQual([scores, []]), { teams: 4, events: 1, wins: 1, counted: 2, score: 52.5 });
});

test('without published playoffs or full posted qualification results, does not provide a benchmark', () => {
  assert.deepEqual(playoffQualSample({ matches: quals }, { rankings: ranks }), []);
  const unposted = match('QUALIFICATION', 3, [14584, 2], [3, 4], 0, 0, false);
  assert.deepEqual(playoffQualSample({ matches: [...quals, unposted, ...playoffs] }, { rankings: ranks }), []);
  assert.equal(averagePlayoffQual([[]]), null);
});

test('does not fabricate missing or conflicting ranking data', () => {
  const matches = { matches: [...quals, ...playoffs] };
  assert.deepEqual(playoffQualSample(matches, {}), []);
  assert.deepEqual(playoffQualSample(matches, { rankings: [ranks[0], rank(14584, 0, 2), ranks[1], rank(2, 3, 2)] }),
    [{ wins: 0, counted: 2, score: 25 }]);
});
