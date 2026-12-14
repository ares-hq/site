import assert from 'node:assert/strict';
import test from 'node:test';
import { legacyScoreSummary, readPostedPoints } from '../components/teamInfo/legacyScoreSummary.ts';

test('uses the recorded phase subtotal with season aliases, including a reported zero', () => {
  const row = { autoPoints: 0, dcPoints: 172, teleopPoints: 182, endGamePoints: 12, penaltyPointsCommitted: 0 };
  for (let year = 2019; year <= 2025; year++) {
    assert.equal(readPostedPoints([row], legacyScoreSummary(year, 'Autonomous')), 0);
    assert.equal(readPostedPoints([row], legacyScoreSummary(year, 'Teleoperated')), year === 2022 ? 172 : 182);
    assert.equal(readPostedPoints([row], legacyScoreSummary(year, 'Endgame')), 12);
    assert.equal(readPostedPoints([row], legacyScoreSummary(year, 'Penalties & Fouls')), 0);
  }
});

test('does not guess missing totals from counts or turn strings into posted numeric scores', () => {
  const keys = legacyScoreSummary(2022, 'Autonomous');
  assert.equal(readPostedPoints([{ autoTerminal: 2, autoPoints: '8' }], keys), null);
  assert.equal(readPostedPoints([{ autoPoints: 0 }, { autoPoints: 8 }], keys), 0);
  assert.equal(readPostedPoints([{ autoPoints: null }, { autoPoints: 8 }], keys), 8);
});
