import test from 'node:test';
import assert from 'node:assert/strict';
import { collectTeamSeasonHistory, isMissingTeam } from './team-season-history.ts';

test('only the explicit no-row PostgREST response counts as a missing team', () => {
  assert.equal(isMissingTeam({ code: 'PGRST116', details: 'The result contains 0 rows' }), true);
  assert.equal(isMissingTeam({ code: 'PGRST116', details: 'The result contains 2 rows' }), false);
  assert.equal(isMissingTeam({ code: 'PGRST116', details: 'The result contains 10 rows' }), false);
  assert.equal(isMissingTeam({ code: 'PGRST116' }), false);
  assert.equal(isMissingTeam({ code: '503', details: 'The result contains 0 rows' }), false);
  assert.equal(isMissingTeam(null), false);
});

test('keeps successful history and confirmed empty years separately from failed requests', async () => {
  const data = { teamNumber: 19666, overallOPR: 178.85 };
  const result = await collectTeamSeasonHistory([2021, 2022, 2023, 2024, 2025], async (year) => {
    if (year === 2021) throw { code: 'PGRST116', details: 'The result contains 0 rows' };
    if (year === 2022) throw new Error('Network error');
    if (year === 2023) throw { code: 'PGRST116', details: 'The result contains 2 rows' };
    if (year === 2024) return null;
    return data;
  });
  assert.deepEqual([...result.data], [[2021, null], [2024, null], [2025, data]]);
  assert.deepEqual(result.failedYears, [2022, 2023]);

  const seen = [];
  const retry = await collectTeamSeasonHistory(result.failedYears, async (year) => {
    seen.push(year);
    if (year === 2022) return data;
    throw new Error('Still unavailable');
  });
  assert.deepEqual(seen, [2022, 2023]);
  assert.deepEqual([...retry.data], [[2022, data]]);
  assert.deepEqual(retry.failedYears, [2023]);
});
