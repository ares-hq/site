import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventForecastRatings, fieldOutlook } from './event-forecast.ts';

test('only accepts roster teams with genuinely ranked ratings, preserves real zeroes and leaves missing Endgame unknown', () => {
  const map = eventForecastRatings([
    { teamNumber: 1, overallOPR: 0, overallRank: 4, endgameOPR: 0, endgameRank: 1 },
    { teamNumber: 2, overallOPR: 18, overallRank: 2, endgameOPR: 0, endgameRank: 0 },
    { teamNumber: 3, overallOPR: 120, overallRank: 0 },
    { teamNumber: 4, overallOPR: 22, overallRank: 1 },
    { teamNumber: 4, overallOPR: 23, overallRank: 1 },
    { teamNumber: 99, overallOPR: 40, overallRank: 3 },
  ], new Set([1,2,3,4]));
  assert.deepEqual([...map], [[1, { opr:0,endgame:0 }], [2, { opr:18,endgame:null }]]);
});

test('field quartile uses rated registrants only and is withheld for a partial or thin field', () => {
  const teams = Array.from({ length: 16 },(_,i) => ({ number:i+1, name:'Team '+(i+1) }));
  const ratings = new Map(teams.slice(0,8).map(({ number }) => [number, { opr:number*10, endgame:2 }]));
  const roster = { status:'listed', total:16, teams };
  assert.deepEqual(fieldOutlook(roster, ratings),{
    rankedCount:8, listedCount:16, median:45, upperQuartile:70,
    leaders:[8,7,6,5].map(number => ({ number, name:'Team '+number, opr:number*10 })),
  });
  assert.equal(fieldOutlook({ ...roster, status:'partial' }, ratings).upperQuartile, null);
  assert.equal(fieldOutlook(roster, new Map([[1,{ opr:10,endgame:1 }]])).median, null);
});
