import assert from 'node:assert/strict';
import test from 'node:test';
import { areaFromLocation, collectLocalRankPages, localRankRows, rankingArea } from './local-rankings.ts';

const area = { subdivision: 'AZ', country: 'USA' };
const row = (teamNumber, overallOPR, location = 'Tucson, AZ, USA', overallRank = 9) => ({ teamNumber, overallOPR, location, overallRank });

test('uses the home subdivision and country, not venue or an incomplete city/country string', () => {
  assert.deepEqual(areaFromLocation('Tucson, AZ, USA'), area);
  assert.deepEqual(areaFromLocation('Some neighborhood, Montréal, Québec, Canada'), { subdivision: 'Québec', country: 'Canada' });
  for (const location of [null, 'Tucson, USA', 'Tucson, , USA', 'Tucson, Unknown, USA', 'Tucson, AZ, N/A']) {
    assert.equal(areaFromLocation(location), null);
  }
  for (const bad of ['A%', '_', 'AZ, USA', 'AZ*', ['AZ'], 'AZ\\']) assert.equal(rankingArea(bad, 'USA'), null);
});

test('ranks scored neighbors by season OPR with shared ranks; preserves scored zero and excludes unknowns', () => {
  const rows = [
    row(1, 12), row(2, 22), row(3, 22, 'PHOENIX, az, usa'), row(4, 0), row(5, -1),
    row(6, 100, 'Paris, AZ, France'), row(7, 100, 'Fremont, CA, USA'), row(8, 80, undefined, 0),
    row(9, null), row(10, undefined), row(11, 4, 'Phoenix, Other AZ, USA'),
  ];
  assert.deepEqual(localRankRows(rows, area).map(x => [x.teamNumber, x.overallRank, x.overallOPR]), [
    [2, 1, 22], [3, 1, 22], [1, 3, 12], [4, 4, 0], [5, 5, -1],
  ]);
  assert.equal(rows[0].overallRank, 9);
});

test('continues through server-limited and short pages; errors do not return partial ranks', async () => {
  const ids = [1, 3, 250, 1001, 1002];
  const reads = [];
  const rows = await collectLocalRankPages(async after => {
    reads.push(after);
    return ids.filter(id => id > after).slice(0, 2).map(id => row(id, id));
  });
  assert.deepEqual(rows.map(x => x.teamNumber), ids);
  assert.deepEqual(reads, [0, 3, 1001, 1002]);
  await assert.rejects(collectLocalRankPages(async () => [row(1, 5)]));
  await assert.rejects(collectLocalRankPages(async after => {
    if (after) throw new Error('network');
    return [row(1, 5)];
  }), /network/);
});

test('each scoring phase has its own rank and eligibility; unknown is not zero', () => {
  const rows = [
    { ...row(1, 50), autoOPR: 5, autoRank: 10, teleOPR: 31, teleRank: 3, endgameOPR: 0, endgameRank: 71 },
    { ...row(2, 49), autoOPR: 10, autoRank: 5, teleOPR: 31, teleRank: 7, endgameOPR: null, endgameRank: 5 },
    { ...row(3, 48), autoOPR: 20, autoRank: 0, teleOPR: -1, teleRank: 9, endgameOPR: 3, endgameRank: 18 },
    { ...row(4, 100, 'LA, CA, USA'), autoOPR: 44, autoRank: 1, teleOPR: 44, teleRank: 1, endgameOPR: 44, endgameRank: 1 },
  ];
  assert.deepEqual(localRankRows(rows, area).map(x => [x.teamNumber, x.overallRank, x.autoRank, x.teleRank, x.endgameRank]), [
    [1, 1, 2, 1, 2], [2, 2, 1, 1, undefined], [3, 3, undefined, 3, 1],
  ]);
});

test('the region directory groups full catalogs and accepts names or state codes', async () => {
  const { rankingRegions, filterRankingRegions, regionName } = await import('./local-rankings.ts');
  const regions = rankingRegions([
    row(100, 10, 'Tucson, AZ, USA'), row(200, 11, 'Phoenix, az, usa'),
    row(9000, 9, 'Waterloo, ON, Canada'), row(9010, 9, 'Montréal, QC, Canada'),
    row(850, 9, 'Somewhere, Unknown, USA'),
  ]);
  assert.equal(regions.length, 3);
  assert.deepEqual(filterRankingRegions(regions, 'Arizona United States'), [
    { subdivision: 'AZ', country: 'USA', teamCount: 2, averageOpr: 10.5, averageWorldRank: 9, rank: null },
  ]);
  assert.equal(regionName(filterRankingRegions(regions, 'ontario can')[0]), 'Ontario');
  assert.equal(regionName(filterRankingRegions(regions, 'quebec')[0]), 'Québec');
  assert.deepEqual(filterRankingRegions(regions, 'California'), []);
});

test('regional standings use all scored teams, keep true zeroes and assign tied ranks before filtering', async () => {
  const { rankingRegions, filterRankingRegions } = await import('./local-rankings.ts');
  const regions = rankingRegions([
    row(1, 20, 'A, AZ, USA', 25), row(2, 0, 'B, AZ, USA', 95),
    row(3, 10, 'A, CA, USA', 78), row(4, 8, 'A, TX, USA', 100),
    row(5, null, 'C, AZ, USA', 1), row(6, 99, 'D, AZ, USA', 0),
    row(7, 100, 'Nowhere', 1), row(8, 90, 'Brentwood, TN, USA', 3),
    ...[11, 12, 13].map(id => row(id, 10, 'C, AZ, USA', 60)),
    ...[21, 22, 23, 24].map(id => row(id, 10, 'C, CA, USA', 78)),
    ...[31, 32, 33, 34].map(id => row(id, 8, 'C, TX, USA', 100)),
  ]);
  assert.deepEqual(regions.map(r => [r.subdivision, r.rank, r.teamCount, r.averageOpr, r.averageWorldRank]), [
    ['TN', null, 1, 90, 3], ['AZ', 1, 5, 10, 60], ['CA', 1, 5, 10, 78], ['TX', 3, 5, 8, 100],
  ]);
  assert.equal(filterRankingRegions(regions, 'Texas')[0].rank, 3);
});

test('counted region pages overlap requests, preserve order and validate total at the end', async () => {
  const { collectCountedRegionPages } = await import('./local-rankings.ts');
  const ids = Array.from({ length: 13 }, (_, i) => ({ teamNumber: i + 1 }));
  let active = 0, max = 0;
  const calls = [];
  const result = await collectCountedRegionPages(async (offset, count) => {
    calls.push([offset, count]);
    max = Math.max(max, ++active);
    await Promise.resolve();
    --active;
    return { rows: ids.slice(offset, offset + 3), count: count ? ids.length : null };
  }, 3, 2);
  assert.deepEqual(result, ids);
  assert.deepEqual(calls, [[0, true], [3, false], [6, false], [9, false], [12, true]]);
  assert.equal(max, 2);
});

test('counted region pages reject missing counts, short pages, duplicate IDs and changed totals', async () => {
  const { collectCountedRegionPages } = await import('./local-rankings.ts');
  const items = [1, 2, 3, 4, 5].map(teamNumber => ({ teamNumber }));
  for (const reason of ['missing', 'short', 'duplicate', 'changed']) {
    const result = await collectCountedRegionPages(async (offset, count) => ({
      count: !count || reason === 'missing' ? null : reason === 'changed' && offset > 0 ? 6 : 5,
      rows: reason === 'short' && offset === 0 ? items.slice(0, 1)
        : reason === 'duplicate' && offset === 2 ? items.slice(1, 3)
        : items.slice(offset, offset + 2),
    }), 2);
    assert.equal(result, null, reason);
  }
  assert.deepEqual(await collectCountedRegionPages(async () => ({ rows: [], count: 0 })), []);
});

test('region rank filters accept exact, inclusive range and top N without changing region ranks', async () => {
  const { readRegionRankFilter, areaFromRegionRoute, routeRegion } = await import('./local-rankings.ts');
  assert.deepEqual(readRegionRankFilter('149'), { min: 149, max: 149 });
  assert.deepEqual(readRegionRankFilter('12–24'), { min: 12, max: 24 });
  assert.deepEqual(readRegionRankFilter('Top 20'), { min: 1, max: 20 });
  for (const query of ['', '0', '1-', '6-2', '1-2-3', '-1', 'NaN']) assert.equal(readRegionRankFilter(query), null, query);
  const area = { subdivision: 'Québec', country: 'Canada' };
  assert.deepEqual(areaFromRegionRoute(routeRegion(area)), area);
  assert.equal(areaFromRegionRoute('A%~USA'), null);
  assert.equal(areaFromRegionRoute('missing-country'), null);
});
