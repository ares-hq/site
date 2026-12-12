import assert from 'node:assert/strict';
import test from 'node:test';
import { junctionCoordinate, scoreVisualData } from './matchScoreVisualData.ts';

const grid = () => Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => []));

test('POWERPLAY stacks use audience-side cells, preserve order and share one absolute-color map', () => {
  const red = grid(), blue = grid();
  red[4][0] = ['MY_CONE', 'OTHER_CONE', 'MY_R2_BEACON'];
  blue[4][0] = ['OTHER_CONE', 'MY_CONE', 'OTHER_R2_BEACON'];
  const v = scoreVisualData({ alliances: [
    { alliance: 'Blue', dcJunctions: blue, autoPoints: 0, dcPoints: 57, endgamePoints: 47, penaltyPointsCommitted: 0, totalPoints: 174 },
    { alliance: 'Red', dcJunctions: red, autoPoints: 20, dcPoints: 37, endgamePoints: 6, penaltyPointsCommitted: 70, totalPoints: 63 },
  ] }, 2022);
  assert.equal(junctionCoordinate(0, 0), 'V5');
  assert.equal(junctionCoordinate(0, 4), 'Z5');
  assert.equal(junctionCoordinate(4, 0), 'V1');
  assert.deepEqual(v.driver[4][0], [{color: 'red',kind: 'cone'}, {color: 'blue',kind: 'cone'}, {color: 'red',kind: 'beacon'}]);
  assert.deepEqual(v.final, {label: 'Final score', red: 63, blue: 174});
  assert.equal(v.metrics[0].blue, 0);
});

test('does not display ambiguous positional data, misuse modern data, or fabricate zeros', () => {
  const red = grid(), blue = grid();
  red[0][0] = ['MY_CONE'];
  blue[0][0] = ['MY_CONE'];
  const input = { alliances: [{ alliance: 'Red', dcJunctions: red, autoPoints: 0, teleopPoints: 55 }, { alliance: 'Blue', dcJunctions: blue, autoPoints: null }] };
  assert.equal(scoreVisualData(input, 2022).driver, null);
  assert.equal(scoreVisualData(input, 2026).driver, null);
  assert.deepEqual(scoreVisualData(input, 2026).metrics[0], { label: 'Autonomous', red: 0, blue: null });
  assert.equal(scoreVisualData({ alliances: [{ alliance: 'Red', autoPoints: '0' }] }, 2022), null);
});
