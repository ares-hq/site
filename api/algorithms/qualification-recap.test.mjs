import test from 'node:test';
import assert from 'node:assert/strict';
import { qualificationRecap, readRecapStandings, recordRate } from './qualification-recap.ts';
const ent = (number, surrogate = false) => ({ number, surrogate });
const fixture = [
  { number: 14, red: [ent(3), ent(4)], blue: [ent(1), ent(2)], foulScores: {
    redFinal: 76, blueFinal: 68, redAwarded: 20, blueAwarded: 0 } },
  { number: 15, red: [ent(1), ent(3)], blue: [ent(4), ent(2)], foulScores: {
    redFinal: 3, blueFinal: 1, redAwarded: 2, blueAwarded: 0 } },
  { number: 16, red: [ent(1), ent(2)], blue: [ent(4), ent(5)], foulScores: null },
  { number: 17, red: [ent(1, true), ent(2)], blue: [ent(4), ent(5)], foulScores: {
    redFinal: 4, blueFinal: 0, redAwarded: 0, blueAwarded: 0 } },
];
test('uses official ranking, signed foul adjustments, and balanced per-match rank coverage', () => {
  const standings = readRecapStandings({ rankings: [
    { teamNumber: 1, rank: 2, wins: 1, losses: 3, ties: 0, matchesCounted: 4 },
    { teamNumber: 2, rank: 5 }, { teamNumber: 3, rank: 6 }, { teamNumber: 4, rank: 1 },
  ] });
  assert.deepEqual(qualificationRecap(fixture, standings).get(1), {
    eligible: 3, expected: 4, official: { wins: 1, losses: 3, ties: 0 },
    noFouls: { wins: 1, losses: 0, ties: 1, matches: 2 },
    partner: { average: 5.3, matches: 3 }, opponents: { average: 3.3, matches: 2 },
  });
});
test('missing ranks do not zero-fill; missing foul data does not obstruct rank averages', () => {
  const ranks = readRecapStandings({ rankings: [{ teamNumber: 2, rank: 1 }, { teamNumber: 4, rank: 1 }] });
  const row = qualificationRecap(fixture.slice(2, 3), ranks).get(1);
  assert.equal(row.noFouls, null);
  assert.equal(row.opponents, null);
  assert.deepEqual(row.partner, { average: 1, matches: 1 });
  assert.equal(qualificationRecap(fixture, new Map()).get(3).noFouls.losses, 1);
});
test('rejects malformed standings and duplicate ids, and never sorts an empty record as a loss', () => {
  assert.equal(readRecapStandings({}), null);
  const result = readRecapStandings({ rankings: [
    { teamNumber: 1, rank: 1 }, { teamNumber: 1, rank: 2 }, { teamNumber: 2, rank: 0 },
    { teamNumber: 3, rank: 3, teamName: ' Named team ', wins: '0', ties: 0, losses: 0 },
  ] });
  assert.deepEqual([...result.keys()], [3]);
  assert.equal(result.get(3).record, null);
  assert.equal(result.get(3).name, 'Named team');
  assert.equal(recordRate({ wins: 0, losses: 0, ties: 0 }), null);
  assert.equal(recordRate({ wins: 1, losses: 0, ties: 1 }), .75);
});
