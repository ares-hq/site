import assert from 'node:assert/strict';
import {test} from 'node:test';
import {advancementRules,officialAdvancement,officialPointSnapshot,regionalAllocation,planPriorReports,bestPriorPoints} from './event-advancement.ts';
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

test('preserves published allocations before criteria exist and does not report 0 as configured',()=>{
 assert.deepEqual(officialAdvancement({advancesTo:'FIRST Championship & Premier Events',slots:6,fcmpReserved:2,advancement:null}),
   {destination:'FIRST Championship & Premier Events',slots:6,reserved:2,rows:[]});
 assert.deepEqual(officialAdvancement({advancesTo:'USAZCMP',slots:0,fcmpReserved:0,advancement:null}),
   {destination:'USAZCMP',slots:null,reserved:null,rows:[]});
 assert.equal(officialAdvancement({slots:0,advancement:[]}).slots,0);
 assert.equal(officialAdvancement({slots:5,fcmpReserved:6,advancement:null}).reserved,null);
});

test('only an exact regional championship may use the official regional allocation',()=>{
 const live=[{rcmpEventCode:'NZCMP',regionCode:'NZ',totalSlots:6,fcmpReserved:2},
   {rcmpEventCode:'USAZCMP',regionCode:'USAZ',totalSlots:5,fcmpReserved:2},
   {rcmpEventCode:null,regionCode:'XX',totalSlots:3,fcmpReserved:1}];
 assert.deepEqual(regionalAllocation(live,'nzcmp'),{slots:6,reserved:2});
 assert.equal(regionalAllocation(live,'USAZTUQ'),null);
 assert.equal(regionalAllocation([...live,live[0]],'NZCMP'),null);
 assert.equal(regionalAllocation([{rcmpEventCode:'ABCD',totalSlots:4,fcmpReserved:5}],'ABCD'),null);
});

test('prior report plans deduplicate, use only tracked events for registered teams, and exclude the target itself',()=>{
 const roster=[{number:14584,name:'Pioneer 327'},{number:1,name:'One'},{number:2,name:'Two'},{number:3,name:'Three'},{number:4,name:'Four'}];
 const plan=planPriorReports([
   {teamNumber:1,eventsAttended:['usaztuq','QABC','qabc','QZZZ']},
   {teamNumber:2,eventsAttended:'["QABC"]'},
   {teamNumber:3,eventsAttended:['QABC']},
   {teamNumber:4,eventsAttended:'['},
   {teamNumber:9,eventsAttended:['QOUT']},
 ],roster,'USAZTUQ');
 assert.deepEqual([...plan].map(([code,teams])=>[code,[...teams]]),[['QABC',[1,2,3]],['QZZZ',[1]]]);
 assert.deepEqual(bestPriorPoints(roster,plan,new Map([
   ['QABC',[{team:1,total:6},{team:2,total:0},{team:3,total:4},{team:14584,total:60}]],
   ['QZZZ',[{team:1,total:8},{team:2,total:99}]],
   ['QOUT',[{team:14584,total:55}]],
 ])).map(r=>[r.number,r.best?.code??null,r.best?.points??null]),
 [[1,'QZZZ',8],[3,'QABC',4],[2,'QABC',0],[4,null,null],[14584,null,null]]);
});

test('destination source uses exact positive FIRST feeder records only; never infers eligibility', async () => {
 const {listedDestinationTeams}=await import('./event-advancement.ts');
 const roster=[{number:14584,name:'Pioneer 327'},{number:8081,name:'Other'},{number:18538,name:'Third'},{number:1,name:'Unlisted'}];
 const slot=(team, status='FIRST',declined=false)=>({team,slot:1,status,declined});
 const sources=[
  {advancedFrom:'USAZTUQ',advancement:[slot(14584),slot(14584),slot(1,'FIRST',true),slot(777)]},
  {advancedFrom:'USAZFLQ',advancement:[slot(8081),slot(18538,'ALREADY_ADVANCING')]},
  {advancedFrom:'USAZGLQ2',advancement:[slot(1)]},
  {advancedFrom:'USAZWAQ',advancement:null},
  {advancedFrom:null,advancement:[slot(1)]},
  {advancedFrom:'USAZCHQ1',advancement:[{team:1,slot:1,status:'FIRST'}]},
 ];
 assert.deepEqual(listedDestinationTeams(sources,roster,'USAZGLQ2'),[
  {number:8081,name:'Other',sources:['USAZFLQ']},{number:14584,name:'Pioneer 327',sources:['USAZTUQ']}]);
 assert.deepEqual(listedDestinationTeams([],roster,'USAZGLQ2'),[]);
 assert.equal(listedDestinationTeams({error:'unavailable'},roster,'USAZGLQ2'),null);
});

test('incoming feeder reports are positive distinct team entries, not roster assignments', async () => {
  const {publishedIncomingTeams}=await import('./event-advancement.ts');
  const slot=(team,status='FIRST',declined=false)=>({team,slot:1,status,declined});
  const entries=[{advancedFrom:'USAZTUQ',advancement:[slot(14584),slot(14584),slot(3,'FIRST',true),slot(4,'ALREADY_ADVANCING')]},
    {advancedFrom:'USAZFLQ',advancement:[slot(14584),slot(8081)]},
    {advancedFrom:'USAZCMP',advancement:[slot(999)]},{advancedFrom:null,advancement:[slot(888)]},
    {advancedFrom:'USAZGLQ2',advancement:null},{advancedFrom:'USAZGIQ',advancement:[{team:2,slot:0,status:'FIRST',declined:false}]}];
  assert.deepEqual(publishedIncomingTeams(entries,'USAZCMP'),[
    {number:8081,sources:['USAZFLQ']},{number:14584,sources:['USAZFLQ','USAZTUQ']}]);
  assert.deepEqual(publishedIncomingTeams([], 'USAZCMP'), []);
  assert.equal(publishedIncomingTeams(null,'USAZCMP'),null);
});
