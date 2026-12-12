import assert from 'node:assert/strict';
import test from 'node:test';
import {seasonAdjustedFit, fitEvidence} from './fit-prior.ts';

function fixture(total) {
  const alliance = (a,b) => ({team_1:{teamNumber:a},team_2:{teamNumber:b},totalPoints:total,penalty:0});
  return {matchType:'QUALIFICATION',redAlliance:alliance(1,2),blueAlliance:alliance(3,4)};
}
const prior = {opr:20, auto:5, tele:12, endgame:3};
test('stabilizes a single match, gives greater weight to repeated results, keeps missing phases neutral',()=>{
  const small=seasonAdjustedFit([fixture(100)],prior).get(1);
  const larger=seasonAdjustedFit(Array.from({length:10},()=>fixture(100)),prior).get(1);
  assert(small.opr>20&&small.opr<larger.opr&&larger.opr<50);
  for(const key of ['auto','tele','endgame']) assert.ok(Math.abs(small[key]-prior[key])<1e-8);
  assert.equal(fitEvidence(2),'Limited sample');
});
