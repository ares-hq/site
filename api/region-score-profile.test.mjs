import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

const hooks = registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier === './local-rankings' ? './local-rankings.ts' : specifier, context);
} });
const { regionScoreProfile } = await import('./region-score-profile.ts');
hooks.deregister();

test('scores include eligible negative and zero values, with real quartiles and totals', () => {
  const teams = [
    { overallRank: 3, overallOPR: -1.3, autoRank: 1, autoOPR: 0 },
    { overallRank: 2, overallOPR: 0 }, { overallRank: 1, overallOPR: 12.5 },
    { overallRank: 3, overallOPR: 5 }, { overallRank: 4, overallOPR: 10 },
    { overallRank: 0, overallOPR: 80 }, { overallRank: 5, overallOPR: null },
  ];
  const profile = regionScoreProfile(teams, 'overall');
  assert.equal(profile.teams, 5);
  assert.equal(profile.median, 5);
  assert.equal(profile.upperQuartile, 10);
  assert.equal(profile.bins.reduce((sum, bin) => sum + bin.count, 0), 5);
  assert.equal(profile.bins[0].low, -2);
  assert.deepEqual(regionScoreProfile(teams, 'auto'), { teams: 1, mean: 0, median: 0, upperQuartile: null, bins: [] });
  assert.equal(regionScoreProfile(teams, 'endgame'), null);
});

test('does not draw a misleading sample distribution for a single team or identical scores', () => {
  const row = { overallRank: 1, overallOPR: 118.5 };
  assert.deepEqual(regionScoreProfile([row], 'overall').bins, []);
  assert.deepEqual(regionScoreProfile(Array(5).fill(row), 'overall').bins, []);
});
