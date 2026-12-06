import test from 'node:test';
import assert from 'node:assert/strict';
import { comparisonUnits, phaseUnits, projectEventHeat, projectPhaseComparison } from './eventHeatView.ts';

test('takes the strongest average at a shared mechanism, without summing overlapping metrics or mixing units', () => {
  const fieldArea = 'basket';
  const driver = {
    matches: 8, junctionMatches: 0, junctions: [],
    areas: [
      { id: 'high', fieldArea, unit: 'count', red: { total: 15, matches: 5 }, blue: { total: 4, matches: 2 } },
      { id: 'low', fieldArea, unit: 'count', red: { total: 4, matches: 4 }, blue: null },
      { id: 'points', fieldArea, unit: 'points', red: { total: 30, matches: 3 }, blue: null },
    ],
  };
  const event = { phases: { driver } };
  assert.deepEqual(phaseUnits(event, 'driver'), ['count', 'points']);
  const count = projectEventHeat(event, 'driver', 'count');
  assert.deepEqual(count.heat.areas, [{ fieldArea, side: 'red', value: 3 }, { fieldArea, side: 'blue', value: 2 }]);
  assert.equal(count.metrics[0].samples, 7);
  assert.equal(count.metrics[0].average, 19 / 7);
  assert.equal(projectEventHeat(event, 'driver', 'points').heat.areas[0].value, 10);
});

test('exact positions retain per-cell sample counts and distinguish zero from missing', () => {
  const driver = {
    matches: 10, junctionMatches: 8,
    areas: [],
    junctions: [
      { row: 0, col: 0, red: 0, blue: 0, observedMatches: 8 },
      { row: 0, col: 1, red: 0, blue: 0, observedMatches: 0 },
      { row: 0, col: 2, red: 3, blue: 1, observedMatches: 2 },
    ],
  };
  const result = projectEventHeat({ phases: { driver } }, 'driver', 'count');
  assert.equal(result.heat.sampleCount, 10);
  assert.equal(result.junctionMatches, 8);
  assert.deepEqual(result.heat.junctions, [
    { row: 0, col: 0, value: 0 }, { row: 0, col: 2, value: 2 },
  ]);
  assert.equal(projectEventHeat(null, 'endgame', 'count').hasValues, false);
});

test('selected phase toggles project only opted-in phases, with one unit and retained zeros', () => {
  const slice = (unit,total) => ({ matches: 3, junctionMatches: 0, junctions: [],
    areas: [{ id:'example', fieldArea:'hive', unit, red:{total,matches:3}, blue:null }] });
  const event = { phases:{ autonomous:slice('points',3), driver:slice('count',3), endgame:slice('points',0) } };
  assert.deepEqual(comparisonUnits(event,['driver']),['count']);
  assert.deepEqual(comparisonUnits(event,['driver','endgame','autonomous']),['points','count']);
  const points = projectPhaseComparison(event,'points',['endgame','autonomous']);
  assert.deepEqual(points.phases.map((p)=>p.heat.phase),['autonomous','endgame']);
  assert.deepEqual(points.heat.phaseHeat.map(({phase,areas})=>[phase,areas[0].value]), [['autonomous',1],['endgame',0]]);
  assert.equal(projectPhaseComparison(event,'count',['endgame']).heat.phaseHeat,undefined);
  assert.equal(projectPhaseComparison(event,'points',[]).phases.length,0);
});
