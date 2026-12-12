import test from 'node:test';
import assert from 'node:assert/strict';
import {moveShortlistEntry,setShortlistAvailability,shortlistCsv,readShortlist,saveShortlist} from './shortlist.ts';

test('preserves manual rank, flags and notes through browser storage', () => {
  let stored = '';
  const storage = {getItem:()=>stored,setItem:(_key,data)=>{stored=data}};
  const rows = [{teamNumber:3,note:'third'},{teamNumber:8,note:'eighth'}];
  const moved = moveShortlistEntry(rows, 8, -1);
  assert.equal(moveShortlistEntry(moved, 8, -1), moved);
  saveShortlist(storage,'key',setShortlistAvailability(moved,8,true));
  assert.deepEqual(readShortlist(storage,'key'),[{teamNumber:8,note:'eighth',unavailable:true},{teamNumber:3,note:'third'}]);
});

test('exports in pick order with escaping and inert user-provided formulas', () => {
  const result = shortlistCsv([{teamNumber:8,teamName:'Team "Eight"',note:'=1+1', unavailable:true}],{season:2026,eventCode:'EXAMPLE'});
  assert.ok(result.includes('"2026","EXAMPLE","1","8","Team ""Eight""","Unavailable","\'=1+1"'));
});
