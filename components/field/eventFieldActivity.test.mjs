import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({
  resolve(specifier, context, nextResolve) {
    const relative = ['./fieldMatchEvidence', './matchScoreVisualData'].includes(specifier);
    return nextResolve(relative ? specifier + '.ts' : specifier, context);
  },
});
const { eventFieldActivity } = await import('./eventFieldActivity.ts');

const match = (matchNumber, red = {}, blue = {}, matchLevel = 'QUALIFICATION') => ({
  matchNumber,
  matchLevel,
  alliances: [{ alliance: 'BLUE', ...blue }, { alliance: 'Red', ...red }],
});
const grid = () => Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => []));

test('deduplicates qualification evidence, omits playoffs and conflicts, keeps per-alliance denominators', () => {
  const duplicate = match(1, { autoHivePoints: 0, teleopHivePoints: 9 }, { autoHivePoints: 6 });
  const response = { matchScores: [
    duplicate, duplicate, match(2, {}, { autoHivePoints: 10 }),
    match(3, { autoHivePoints: 100 }), match(3, { autoHivePoints: 102 }),
    match(4, { autoHivePoints: 400 }, {}, 'PLAYOFF'),
    match(5),
  ] };
  const out = eventFieldActivity(response, 2026);
  assert.equal(out.receivedRows, 7);
  assert.equal(out.postedMatches, 4);
  assert.equal(out.mappedMatches, 2);
  assert.equal(out.duplicateRows, 2);
  assert.equal(out.ignoredConflicts, 1);
  assert.deepEqual(out.phases.autonomous.areas[0], {
    id: 'auto-hive', fieldArea: 'hive', label: 'Hive scoring', unit: 'points',
    red: { total: 0, matches: 1 }, blue: { total: 16, matches: 2 },
  });
  assert.equal(out.phases.driver.areas[0].blue, null);
  assert.equal(out.phases.endgame.matches, 0);
  assert.equal(out.phases.endgame.junctions.length, 0);
});

test('keeps different metrics even if they use the same mechanism, and never merges units', () => {
  const out = eventFieldActivity({ matchScores: [match(1, { dcTowerHigh: 3, dcTowerMid: 1, autoTowerPoints: 18 })] }, 2020);
  assert.deepEqual(out.phases.driver.areas.map(({ unit, label }) => [unit, label]), [
    ['count', 'High tower rings'], ['count', 'Middle tower rings'],
  ]);
  assert.equal(out.phases.autonomous.areas[0].unit, 'points');
});

test('POWERPLAY only counts exact prefix additions and separates capped beacons with visible coverage', () => {
  const auto = grid(), final = grid();
  auto[4][0] = ['MY_CONE', 'OTHER_CONE'];
  final[4][0] = ['MY_CONE', 'OTHER_CONE', 'MY_CONE', 'OTHER_R1_BEACON'];
  auto[2][1] = ['MY_CONE'];
  final[2][1] = ['OTHER_CONE']; // Changed order/ownership is not inferable.
  auto[0][0] = ['MY_R1_BEACON']; // Invalid Auto baseline at this cell.
  const out = eventFieldActivity({ matchScores: [
    match(1, { autoJunctions: auto, dcJunctions: final }),
    match(2, { autoJunctions: grid() }), // All empty is observed; no final snapshot is missing.
  ] }, 2022);

  const cell = (phase, row, col) => out.phases[phase].junctions.find((j) => j.row === row && j.col === col);
  assert.deepEqual(cell('autonomous', 4, 0), { row: 4, col: 0, red: 1, blue: 1, observedMatches: 2 });
  assert.deepEqual(cell('driver', 4, 0), { row: 4, col: 0, red: 1, blue: 0, observedMatches: 1 });
  assert.deepEqual(cell('endgame', 4, 0), { row: 4, col: 0, red: 0, blue: 1, observedMatches: 1 });
  assert.deepEqual(cell('driver', 3, 3), { row: 3, col: 3, red: 0, blue: 0, observedMatches: 1 });
  assert.equal(cell('driver', 2, 1), undefined);
  assert.equal(cell('endgame', 0, 0), undefined);
  assert.equal(out.phases.autonomous.junctionMatches, 2);
  assert.equal(out.phases.driver.junctionMatches, 1);
  assert.equal(out.phases.driver.junctionCompleteMatches, 0);
  assert.equal(out.phases.endgame.junctionRejectedCells, 2);
});

test('do not infer an exact final hotspot from a final-only snapshot; bounded scan is explicit', () => {
  const out = eventFieldActivity({ matchScores: Array.from({ length: 1003 }, (_, i) => match(i + 1)) }, 2022);
  assert.equal(out.truncated, true);
  assert.equal(out.examinedRows, out.sampleLimit);
  assert.equal(out.postedMatches, out.sampleLimit);
  const missing = eventFieldActivity({ matchScores: [match(1, { dcJunctions: grid(), dcJunctionConePoints: 6 })] }, 2022);
  assert.equal(missing.phases.driver.areas[0].red.total, 6);
  assert.equal(missing.phases.driver.junctionMatches, 0);
  assert.deepEqual(missing.phases.endgame.junctions, []);
});
