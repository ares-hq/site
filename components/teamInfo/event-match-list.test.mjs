import assert from 'node:assert/strict';
import test from 'node:test';
import { eventMatchList } from './event-match-list.ts';

const qual = { key: 'QUALIFICATION:0:1', resultKey: 'Q-1', number: 1, series: 0 };
const practice = { key: 'practice:1', number: 1, series: 0 };
const page = { qual: [qual], practice: [practice], playoff: [], timezone: null, empty: '' };
const detail = { matchType: 'QUALIFICATION', matchNumber: 'Q-1', redAlliance: { totalPoints: 48 }, blueAlliance: { totalPoints: 63 } };
test('practice and scheduled qualify rows coexist; a posted match replaces only its own schedule row', () => {
  assert.deepEqual(eventMatchList([], page).map((m) => m.stage), ['PRACTICE','QUALIFICATION']);
  const both = eventMatchList([detail], page);
  assert.equal(both.length, 2);
  assert.equal(both[1].detailed, detail);
  assert.equal(both[1].published, qual);
});
test('a corrected posted score takes precedence over an older detailed result', () => {
  const corrected = { ...qual, score: { red: 58, blue: 63, postedAt: '2026-12-12T10:55:00' } };
  const [, row] = eventMatchList([detail], { ...page, qual: [corrected] });
  assert.equal(row.detailed, undefined);
  assert.equal(row.published.score.red, 58);
});
