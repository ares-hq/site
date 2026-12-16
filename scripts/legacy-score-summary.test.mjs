import assert from 'node:assert/strict';
import test from 'node:test';
import { legacyBeforePenaltyTotal, legacyPenaltyAward, legacyScoreSummary, readPostedPoints } from '../components/teamInfo/legacyScoreSummary.ts';

test('uses the recorded phase subtotal with season aliases, including a reported zero', () => {
  const row = { autoPoints: 0, dcPoints: 172, teleopPoints: 182, endGamePoints: 12, penaltyPointsCommitted: 0, penaltyPoints: 0 };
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

test('2024 Tucson qualification 7: Red committed five points that Blue received', () => {
  const red = { preFoulTotal: 54, totalPoints: 54, foulPointsCommitted: 5 };
  const blue = { preFoulTotal: 151, totalPoints: 156, foulPointsCommitted: 0 };
  const awards = legacyPenaltyAward([red], [blue]);
  assert.deepEqual(awards, { red: 0, blue: 5 });
  assert.equal(red.preFoulTotal + awards.red, red.totalPoints);
  assert.equal(blue.preFoulTotal + awards.blue, blue.totalPoints);
});

test('supports historic explicit committed totals, without guessing ambiguous or missing awards', () => {
  assert.deepEqual(legacyPenaltyAward([{ penaltyPointsCommitted: 70 }], [{ penaltyPoints: 10 }]),
    { red: null, blue: 70 });
});

test('2025 Tucson qualification 1 repairs the zero placeholders using reconciled phase scores', () => {
  const red = { preFoulTotal: 0, totalPoints: 60, autoPoints: 6, teleopPoints: 39, foulPointsCommitted: 20 };
  const blue = { preFoulTotal: 0, totalPoints: 86, autoPoints: 16, teleopPoints: 50, foulPointsCommitted: 15 };
  assert.equal(legacyBeforePenaltyTotal(2025, [red], [blue]), 45);
  assert.equal(legacyBeforePenaltyTotal(2025, [blue], [red]), 66);
  assert.equal(legacyBeforePenaltyTotal(2025, [{ ...red, totalPoints: 59 }], [blue]), null);
  assert.equal(legacyBeforePenaltyTotal(2025, [{ ...red, teleopPoints: null }], [blue]), null);
  assert.equal(legacyBeforePenaltyTotal(2025, [red], [{ penaltyPoints: 15 }]), null);
});

test('keeps a verified zero and leaves other seasons unchanged', () => {
  assert.equal(legacyBeforePenaltyTotal(2025, [{ preFoulTotal: 0, totalPoints: 5 }], [{ foulPointsCommitted: 5 }]), 0);
  assert.equal(legacyBeforePenaltyTotal(2025, [{ preFoulTotal: 45, totalPoints: 50 }], [{ foulPointsCommitted: 5 }]), 45);
  for (const season of [2019, 2020, 2021, 2022, 2023, 2024]) {
    assert.equal(legacyBeforePenaltyTotal(season, [{ preFoulTotal: 151 }], []), 151);
  }
});
