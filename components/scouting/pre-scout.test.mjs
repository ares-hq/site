import assert from 'node:assert/strict';
import test from 'node:test';
import { preScoutRows } from './pre-scout.ts';

const roster = [{ number: 40, name: 'Rookies' }, { number: 20, name: 'Blue Bot' },
  { number: 10, name: 'Red Bot' }, { number: 30, name: 'Another Bot' }];
const ratings = new Map([[10, { opr: -3, endgame: null }], [20, { opr: 0, endgame: 8 }],
  [30, { opr: 18, endgame: 0 }], [70, { opr: 200, endgame: 100 }]]);
const ids = rows => rows.map(row => row.number);
test('pre-scout never inserts unregistered teams; keeps zero and negative ratings and unranked rows', () => {
  assert.deepEqual(ids(preScoutRows(roster, ratings, '', 'opr', false)), [30, 20, 10, 40]);
  assert.deepEqual(ids(preScoutRows(roster, ratings, '', 'opr', true)), [10, 20, 30, 40]);
  assert.deepEqual(ids(preScoutRows(roster, ratings, '', 'endgame', false)), [20, 30, 10, 40]);
  assert.deepEqual(ids(roster), [40, 20, 10, 30]);
});
test('filters by registered name or number and breaks equal ratings by team number', () => {
  assert.deepEqual(ids(preScoutRows(roster, ratings, ' bOT ', 'number', true)), [10, 20, 30]);
  assert.deepEqual(ids(preScoutRows(roster, ratings, '40', 'opr', false)), [40]);
  const tied = new Map([[30, { opr: 3, endgame: 1 }], [20, { opr: 3, endgame: 1 }]]);
  assert.deepEqual(ids(preScoutRows(roster, tied, '', 'opr', false)), [20, 30, 10, 40]);
});
