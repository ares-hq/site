import assert from 'node:assert/strict';
import {test} from 'node:test';
import {advancementRules,officialAdvancement,officialPointSnapshot} from './event-advancement.ts';
test('does not apply points to older seasons or infer who gets slots',()=>{
 assert.deepEqual(advancementRules(2022),{criteria:false,points:false});
 assert.deepEqual(advancementRules(2024),{criteria:true,points:false});
 assert.deepEqual(advancementRules(2026),{criteria:true,points:true});
 const data=officialAdvancement({advancesTo:'USMISECMP',slots:1,advancement:[
  {team:90,slot:1,status:'ALREADY_ADVANCING'},{team:92,slot:2,status:'FIRST',declined:true},
  {team:95,slot:3,status:'FIRST'},{team:null,slot:4,status:'SOMETHING_NEW'},
 ]});
 assert.deepEqual(data.rows.map(r=>r.status),['Already advancing','Declined','First eligible appearance','Status not published']);
 assert.equal(data.slots,1);
});
test('preserves genuine zero and the reported order while excluding conflicting duplicate rows',()=>{
 assert.deepEqual(officialPointSnapshot([{team:1,points:[10,0]},{team:2,points:[0]},{team:3,points:[10]},
 {team:1,points:[11]},{team:4,points:[null]}]),[{team:2,total:0},{team:3,total:10}]);
});
