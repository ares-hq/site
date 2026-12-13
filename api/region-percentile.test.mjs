import assert from 'node:assert/strict';
import { test } from 'node:test';
import { regionPercentile } from './region-percentile.ts';

const row = (id, averageOpr, rank) => ({
  subdivision: 'R'+id, country: 'USA', rank, teamCount: rank === null ? 1 : 10, averageOpr, averageWorldRank: 99,
});
test('percentile is empirical, tie-aware, and excludes smaller-sample regions', () => {
  const rows = [row(1,-5,5),row(2,10,3),row(3,10,3),row(4,25,2),row(5,30,1),row(6,99,null)];
  const p = regionPercentile(rows,{subdivision:'r2',country:'usa'});
  assert.equal(p.percentile, 40); // 1 below + half of 2 tied, out of 5
  assert.equal(p.count, 5);
  assert.equal(p.rank, 3);
  assert.equal(p.bins.reduce((n, bin) => n + bin.count,0), 5);
  assert.deepEqual(p.curve, []);
  assert.equal(regionPercentile(rows, rows[5]), null);
  assert.equal(regionPercentile(rows.slice(0, 4), rows[0]), null);
});

test('fitted bell reference is separate from observed counts', () => {
  const rows = Array.from({length: 12},(_, i) => row(i, i-2, 12-i));
  const p = regionPercentile(rows, rows[11]);
  assert.equal(p.percentile, 95);
  assert.equal(p.curve.length, 51);
  assert.ok(p.curve.every(point => Number.isFinite(point.y) && point.y >= 0));
  assert.equal(p.bins.reduce((n, bin) => n + bin.count,0), 12);
  assert.ok(p.score <= p.end);
});
