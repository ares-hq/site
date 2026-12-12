import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fieldScoreLedger, fieldScoreAverages } from './fieldScoreLedger.ts';
const draft = (matchNumber,red,blue) => ({matchLevel:'QUALIFICATION',matchNumber,alliances:[
  {alliance:'Red', totalPoints:red, autoPoints:3, teleopPoints:7, foulPointsCommitted:5},
  {alliance:'Blue', totalPoints:blue, autoPoints:0, endgamePoints:4},
]});
test('official score rows preserve zero; unreported values never get invented',()=>{
  const rows=fieldScoreLedger(draft(1,123,0),2026);
  assert.deepEqual(rows.find(x=>x.key==='final'),{key:'final',label:'Official final',red:123,blue:0});
  assert.equal(rows.find(x=>x.key==='driver').blue,null);
  assert.equal(rows.find(x=>x.key==='endgame').red,null);
  assert.equal(rows.find(x=>x.key==='penalties-committed').red,5);
  assert.equal(fieldScoreLedger({},2026).length,0);
});
test('averages only posted detailed qualifications, keeps reporting counts and skips conflicting duplicates',()=>{
  const first=draft(1,50,0), second=draft(2,10,4);
  const rows=fieldScoreAverages([first,first,second,{...draft(3,100,100),matchLevel:'PLAYOFF'},draft(2,98,2)],2026);
  assert.deepEqual(rows.find(x=>x.key==='final').red,{points:50,count:1});
  assert.deepEqual(rows.find(x=>x.key==='final').blue,{points:0,count:1});
});
