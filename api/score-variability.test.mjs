import assert from 'node:assert/strict';
import test from 'node:test';
import { replayScoreVariability, summarizeScoreVariability, timedMatches } from './score-variability.ts';

function fixture(count = 34) {
  const schedule = [[[1,2],[3,4]],[[1,3],[2,4]],[[1,4],[2,3]]];
  return Array.from({ length: count }, (_, i) => {
    const start = new Date(Date.UTC(2026, 11, 12, 9, i * 6)).toISOString();
    const posted = new Date(Date.UTC(2026, 11, 12, 9, i * 6 + 4)).toISOString();
    return schedule[i % 3].map(([a, b], side) => ({
      match: i + 1, color: side ? 'blue' : 'red', teams: [a, b],
      netScore: a * 10 + b * 10 + (i % 4) - side, observed: 999,
      startsAt: start, postedAt: posted,
    }));
  }).flat();
}

test('requires complete paired score and release timestamps; zero is a scored outcome', () => {
  const valid = fixture();
  valid[0].netScore = 0;
  valid[2].postedAt = undefined;
  valid[4].netScore = null;
  valid[6].teams = valid[7].teams;
  const parsed = timedMatches(valid);
  assert.equal(parsed[0].scores[0], 0);
  assert.deepEqual(parsed.slice(0, 2).map(m => m.match), [1, 5]);
});

test('uses only previously published results and treats both alliances as one match cutoff', () => {
  const base = fixture();
  const initial = replayScoreVariability(base, true);
  assert.equal(initial[0].match, 9);
  assert.equal(initial[0].adjusted.score, base[16].netScore);
  const other = base.map(row => ({ ...row, netScore: row.match === 9 || row.match >= 18 ? row.netScore + 800 : row.netScore }));
  const future = replayScoreVariability(other, true);
  assert.deepEqual(future.filter(r => r.match === 9).map(r => r.adjusted.mean), initial.filter(r => r.match === 9).map(r => r.adjusted.mean));
  const mutatedLateScores = base.map(row => ({ ...row, netScore: row.match >= 20 ? row.netScore + 800 : row.netScore }));
  const lateReplay = replayScoreVariability(mutatedLateScores, true);
  assert.deepEqual(lateReplay.find(r => r.match === 20)?.adaptiveRange, initial.find(r => r.match === 20)?.adaptiveRange);
  assert.ok(initial.find(r => r.match === 20)?.adaptiveRange);
  const late = base.map(row => ({ ...row, postedAt: row.match === 8 ? new Date(Date.UTC(2026, 11, 12, 12)).toISOString() : row.postedAt }));
  assert.equal(replayScoreVariability(late)[0].match, 10);
});

test('withholds ranges until prior-replay coverage exists; browser and backtest use same default range', () => {
  const rows = fixture();
  const standard = replayScoreVariability(rows), experiment = replayScoreVariability(rows, true);
  assert.equal(standard.slice(0, 20).some(r => r.adjustedRange), false);
  assert.ok(standard[20].adjustedRange);
  assert.ok(experiment[20].adaptiveRange);
  assert.deepEqual(standard.map(r => r.adjustedRange), experiment.map(r => r.adjustedRange));
  assert.equal(summarizeScoreVariability(standard, 1).n, 26);
  assert.equal(summarizeScoreVariability(standard, 111), null);
});
