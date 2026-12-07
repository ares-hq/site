import assert from 'node:assert/strict';
import test from 'node:test';
import { historyPlot, seasonHistory } from './teamHistoryData.ts';

test('uses actual phase fields, keeps measured zero and negative OPR, and drops unplayed defaults',()=>{
  const seasons = new Map([
    [2026,{overallOPR:0,overallRank:0,events:[],eventsAttended:0}],
    [2025,{overallOPR:-4,overallRank:27,teleOPR:5,teleRank:14}],
    [2023,{events:['CATEST'],overallOPR:0,overallRank:0,teleOPR:null,teleRank:0}],
    [2022,null],
  ]);
  assert.deepEqual(seasonHistory(seasons,'overall'),[
    {year:2023,opr:0,rank:null},
    {year:2024,opr:null,rank:null},
    {year:2025,opr:-4,rank:27},
  ]);
  assert.deepEqual(seasonHistory(seasons,'teleop').at(-1),{year:2025,opr:5,rank:14});
  assert.deepEqual(seasonHistory(seasons,'auto').at(-1),{year:2025,opr:null,rank:null});
  assert.deepEqual(seasonHistory(seasons,'overall',{2025:false}).map(r=>r.year),[2023]);
  assert.deepEqual(seasonHistory({2026:{overallOPR:0} },'overall',{2026:true}),[{year:2026,opr:0,rank:null}]);
});

test('independent plots bridge sparse seasons, reverse ranks and remain bounded at phone/desktop widths',()=>{
  const rows=seasonHistory({
    2019:{overallOPR:4,overallRank:8},2020:{overallOPR:0,overallRank:4},
    2022:{overallOPR:-2,overallRank:1},2023:{overallOPR:-8,overallRank:3},
  },'overall');
  for(const width of [280,336,800,1100]){
    const rank=historyPlot(rows,'rank',width,64);
    const opr=historyPlot(rows,'opr',width,64);
    assert(rank.data[3].y<rank.data[1].y);
    assert.deepEqual(rank.data.map(p=>p.x),opr.data.map(p=>p.x));
    assert.equal(rank.data[2].y,null);
    assert.equal(opr.data[2].y,null);
    assert.deepEqual(opr.lines.map(p=>p.split(' ').length),[2,2]);
    assert.equal(opr.bridges[0], [opr.data[1], opr.data[3]].map(({x,y})=>`${x},${y}`).join(' '));
    assert.deepEqual(rank.observedPoints.map(({year})=>year),[2019,2020,2022,2023]);
    assert.equal(rank.fills.length,2);
    assert(opr.zero>opr.top && opr.zero<opr.bottom);
    assert(opr.data.every(({x,y})=>x>=0 && x<=width && (y===null || (y>=0 && y<=64))));
  }
});

test('one season gets a centered point rather than a line; malformed numeric data is missing',()=>{
  const rows=seasonHistory({2025:{eventsAttended:1,autoOPR:-2,autoRank:-3,teleOPR:'9',teleRank:Number.NaN}},'auto');
  assert.deepEqual(rows,[{year:2025,opr:-2,rank:null}]);
  const plot=historyPlot(rows,'opr',320,64);
  assert.equal(plot.lines.length,0);
  assert.equal(plot.data[0].x,(43+320-13)/2);
  assert.equal(historyPlot(rows,'rank',320,64).hasData,false);
});

test('connects a gap of multiple seasons without fabricating a dot or a solid area',()=>{
  const plot=historyPlot(seasonHistory({2019:{overallOPR:3},2024:{overallOPR:7}},'overall'),'opr',320,84);
  assert.equal(plot.bridges.length,1);
  assert.equal(plot.fills.length,0);
  assert.equal(plot.lines.length,0);
  assert.deepEqual(plot.observedPoints.map(({year})=>year),[2019,2024]);
});
