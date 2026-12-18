import assert from 'node:assert/strict';
import test from 'node:test';
import { qualificationLineups, scheduleStrength } from './schedule-strength.ts';
import { isPostedEventResult } from '../event-results-state.ts';

const make = (matchNumber, numbers, extra = {}, flags = []) => ({
  matchNumber, tournamentLevel:'QUALIFICATION', scoreRedFinal:0, scoreBlueFinal:0,
  postResultTime:'2026-12-12T10:00:00',
  teams:numbers.map((teamNumber, i) => ({ station:['Red1','Red2','Blue1','Blue2'][i], teamNumber, ...flags[i] })),
  ...extra,
});
const lineups = raw => qualificationLineups(raw,isPostedEventResult);
const ratings = new Map([[1,100],[2,80],[3,12],[4,-2]]);

test('only counts posted, unique qualifications with four playable stations, preserving a real 0–0', () => {
  const normal = [1,2,3,4];
  const data = lineups([
    make(1,normal), make(2,normal,{postResultTime:null}),
    make(3,normal,{tournamentLevel:'PLAYOFF'}),make(3,normal,{tournamentLevel:'PRACTICE'}),
    make(4,[1,2,3]),make(5,[1,2,3,3]),make(6,normal,{},[{}, {dq:true}]),
    make(7,normal),make(7,normal),make(8,normal,{},[{station:'Red2'}]),
  ]);
  assert.equal(data.length,1);
  assert.deepEqual(data[0].blue.map(team => team.number),[3,4]);
});

test('ranks opposing combined OPR with shared midranks and ignores the focal partner', () => {
  const data = lineups([1,2,3].map(n => make(n,[1,2,3,4])));
  const result = scheduleStrength(data,ratings);
  assert.deepEqual(result.get(1),{ score:17, opponentOpr:10, counted:3, played:3 });
  assert.deepEqual(result.get(4),{ score:83, opponentOpr:180, counted:3, played:3 });
  const even = new Map([[1,0],[2,0],[3,0],[4,0]]);
  assert.deepEqual([...scheduleStrength(data,even).values()].map(r => r.score),[50,50,50,50]);
});

test('refuses short samples, removes surrogate appearances from a team’s own coverage, and does not treat missing ratings as zero', () => {
  const base = [1,2,3].map(n => make(n,[1,2,3,4]));
  assert.equal(scheduleStrength(lineups(base.slice(1)),ratings).size,0);
  const surrogate = make(3,[1,2,3,4],{},[{surrogate:true}]);
  assert.equal(scheduleStrength(lineups([...base.slice(0,2),surrogate]),ratings).has(1),false);
  assert.equal(scheduleStrength(lineups(base),new Map([[1,1],[2,2],[3,3]])).size,0);
  const unmatched = lineups([...base,make(4,[1,2,5,6]),make(5,[1,2,5,6])]);
  assert.equal(scheduleStrength(unmatched,ratings).has(1),false);
});

test('counts repeat pairings as separate games and allows exact 75% rated coverage', () => {
  const regular = [1,2,3].map(n => make(n,[1,2,3,4]));
  const data = lineups([...regular, make(4,[1,2,5,6])]);
  assert.deepEqual(scheduleStrength(data,ratings).get(1),{ score:17, opponentOpr:10, counted:3, played:4 });
});
