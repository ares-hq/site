import assert from 'node:assert/strict';
import test from 'node:test';
import { foulLuck } from './foul-luck.ts';
import { qualificationLineups } from './schedule-strength.ts';
import { isPostedEventResult } from '../event-results-state.ts';

const match = (id, red, blue, redCommitted, blueCommitted, extra = {}) => ({
  matchNumber: id, tournamentLevel: 'QUALIFICATION', postResultTime: '2026-12-12T10:00:00',
  scoreRedFinal: red, scoreBlueFinal: blue, scoreRedFoul: redCommitted, scoreBlueFoul: blueCommitted,
  teams: [1, 2, 3, 4].map((teamNumber, i) => ({ teamNumber, station: ['Red1', 'Red2', 'Blue1', 'Blue2'][i] })),
  ...extra,
});
const calculate = (...matches) => foulLuck(qualificationLineups(matches, isPostedEventResult));
const unchanged = (id) => match(id, 9, 19, 0, 0);

test('removes both awarded foul totals, not just the apparent winner’s; attributes each swing in both directions', () => {
  // Red 50 - 15 = 35, Blue 45 - 5 = 40: a red gain and a blue loss.
  const r = calculate(match(1, 50, 45, 5, 15), unchanged(2), unchanged(3));
  assert.deepEqual(r.get(1), { played: 3, checked: 3, helped: [1], hurt: [], direction: 'up' });
  assert.deepEqual(r.get(3), { played: 3, checked: 3, helped: [], hurt: [1], direction: 'down' });
  const equal = calculate(match(1, 50, 45, 15, 15), unchanged(2), unchanged(3));
  assert.equal(equal.get(1).direction, 'even');
});

test('changes to/from a tie count once, and equally many gains/losses produce a neutral dash', () => {
  const r = calculate(match(1, 55, 55, 0, 5), match(2, 50, 55, 0, 0), match(3, 50, 55, 5, 0));
  assert.deepEqual(r.get(1), { played: 3, checked: 3, helped: [1], hurt: [3], direction: 'even' });
});

test('missing and impossible fields are unknown, while an explicit posted 0–0 contributes to coverage', () => {
  const r = calculate(match(1, 0, 0, 0, 0), match(2, 10, 20, null, 0), match(3, 15, 25, 0, 16));
  assert.deepEqual(r.get(1), { played: 3, checked: 1, helped: [], hurt: [], direction: 'unknown' });
});

test('partial data cannot be shown as even or supply a flippable arrow', () => {
  const gain = id => match(id, 50, 45, 5, 15);
  const noFouls = match(4, 0, 0, undefined, undefined);
  assert.equal(calculate(gain(1), unchanged(2), unchanged(3), noFouls).get(1).direction, 'unknown');
  assert.equal(calculate(gain(1), gain(2), unchanged(3), noFouls).get(1).direction, 'up');
});

test('excludes duplicate match records, unposted matches, playoffs, DQs and own surrogate appearances', () => {
  const surrogate = unchanged(1);
  surrogate.teams[0].surrogate = true;
  const dq = unchanged(2);
  dq.teams[0].dq = true;
  const r = calculate(surrogate, dq, unchanged(3), unchanged(3),
    match(4, 0, 0, 0, 0, { postResultTime: '' }),
    match(5, 0, 0, 0, 0, { tournamentLevel: 'PLAYOFF' }), unchanged(6), unchanged(7));
  assert.equal(r.get(1).played, 2);
  assert.equal(r.get(1).direction, 'unknown');
  assert.equal(r.get(2).played, 3);
});
