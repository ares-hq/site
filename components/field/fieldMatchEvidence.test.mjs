import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Expo/TypeScript resolve this local extension differently from Node ESM.
registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier === './matchScoreVisualData' ? specifier + '.ts' : specifier, context);
  },
});
const { fieldMatchEvidence } = await import('./fieldMatchEvidence.ts');

const scores = (red, blue = {}) => ({ alliances: [
  { alliance: 'bLuE', ...blue }, { alliance: 'RED', ...red },
] });

test('official area rows span every season, keep phases and distinguish reported zero from missing', () => {
  for (const [year, rawField, area, phase, unit] of [
    [2019, 'autoPlaced', 'foundation', 'autonomous', 'count'],
    [2020, 'endPowerShotPoints', 'power-shot', 'endgame', 'points'],
    [2021, 'driverControlledSharedHubPoints', 'shared-hub', 'driver', 'points'],
    [2022, 'dcTerminalConePoints', 'terminal', 'driver', 'points'],
    [2023, 'mosaicPoints', 'backdrop', 'match', 'points'],
    [2024, 'teleopSpecimenHigh', 'chamber', 'driver', 'count'],
    [2025, 'teleopDepotPoints', 'depot', 'driver', 'points'],
    [2026, 'teleopHivePoints', 'hive', 'driver', 'points'],
  ]) {
    const evidence = fieldMatchEvidence(scores({ [rawField]: 0 }, { [rawField]: 6 }), year);
    assert.equal(evidence.areas.length, 1, String(year));
    assert.deepEqual(evidence.areas.map(({ id, label, ...other }) => other), [{ fieldArea: area, phase, unit, red: 0, blue: 6 }]);
    const partial = fieldMatchEvidence(scores({[rawField]: 4}), year);
    assert.equal(partial.areas[0].blue, null);
    assert.equal(evidence.hasExactPositions, false);
  }
});

test('does not reinterpret unrelated or malformed values as position or a zero', () => {
  assert.equal(fieldMatchEvidence(scores({ teleopHiveTips: 0, teleopHivePoints: '10' }), 2026), null);
  assert.equal(fieldMatchEvidence(scores({ autoSampleNet: -1, autoSampleHigh: null }), 2024), null);
  assert.equal(fieldMatchEvidence(scores({ dcTowerHigh: 7 }), 2040), null);
  assert.equal(fieldMatchEvidence({ alliances: [{ team: 123, autoTowerPoints: 10 }] }, 2020), null);
});

test('POWERPLAY stays audience-oriented, preserves exact stack order, and never maps conflicting sources', () => {
  const create = () => Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => []));
  const red = create(), blue = create();
  red[4][0] = ['MY_CONE', 'OTHER_CONE', 'MY_R1_BEACON'];
  blue[4][0] = ['OTHER_CONE', 'MY_CONE', 'OTHER_R1_BEACON'];
  const evidence = fieldMatchEvidence(scores({ dcJunctions: red }, { dcJunctions: blue }), 2022);
  assert.equal(evidence.hasExactPositions, true);
  assert.deepEqual(evidence.junctions, { auto: null, final: [{ row: 4, col: 0, cones: ['red', 'blue'], beacon: 'red' }] });
  blue[4][0] = ['OTHER_CONE', 'MY_CONE'];
  assert.equal(fieldMatchEvidence(scores({ dcJunctions: red }, { dcJunctions: blue }), 2022), null);
  blue[4][0] = ['OTHER_CONE', 'OTHER_R1_BEACON', 'MY_CONE'];
  assert.equal(fieldMatchEvidence(scores({}, { dcJunctions: blue }), 2022), null);
});

test('BioBuzz treats the four named flowers as shared snapshots, retaining reported empties', () => {
  const red = { redAllianceFlower: [], scoringFlower: ['POLLEN', 'RED_NECTAR'], audienceFlower: ['POLLEN'] };
  const blue = { redAllianceFlower: [], scoringFlower: ['POLLEN', 'RED_NECTAR'], audienceFlower: ['BLUE_NECTAR'] };
  assert.deepEqual(fieldMatchEvidence(scores(red, blue), 2026).flowers, [
    { id: 'flower-red', label: 'Red alliance flower', pieces: [] },
    { id: 'flower-scoring', label: 'Scoring-side flower', pieces: ['POLLEN', 'RED_NECTAR'] },
  ]);
});

test('DECODE preserves reported slot ordering and empty markers without applying direction', () => {
  const known = ['GREEN', 'PURPLE', 'NONE', 'GREEN', 'PURPLE', 'GREEN', 'GREEN', 'GREEN', 'NONE'];
  const fixture = scores({ autoClassifierState: known }, { teleopClassifierState: ['PURPLE'] });
  const v = fieldMatchEvidence(fixture, 2025);
  assert.deepEqual(v.classifier, { auto: { red: known, blue: null }, driver: null });
  assert.equal(v.hasExactPositions, false);
});
