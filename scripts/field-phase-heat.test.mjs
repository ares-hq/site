import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHeatOverlay, validateHeatOverlay } from '../public/field/field-overlay.js';

const names = ['autonomous','driver','endgame'];
const toneKeys = ['230,130,22','24,167,98','219,66,69'];
const phase = (phase,value) => ({phase,junctions:[{row:2,col:2,value}]});
const payload = (phaseHeat, unit='count') => ({
  type:'ares:field-overlay:v1',context:'heat',season:2022,
  heat:{phase:'autonomous',unit,sampleCount:12,phaseHeat},
});
const draw = (data) => {
  const drawn = [];
  const result = buildHeatOverlay({heatFace:(points,alpha,color)=>drawn.push({points,alpha,color:String(color)})},
    validateHeatOverlay(data,2022));
  return {drawn,result};
};

test('blends phase colors proportionately on one surface, independent of input order',()=>{
  const layers=names.map((name,i)=>phase(name,3**i));
  const {drawn,result}=draw(payload(layers));
  assert.equal(result.mode,'heat-compare');
  const expected=toneKeys[0].split(',').map((_,channel)=>Math.round(Math.sqrt(
    toneKeys.reduce((sum,color,i)=>sum+3**i*Number(color.split(',')[channel])**2,0)/13)));
  assert.deepEqual([...new Set(drawn.map(face=>face.color))],[String(expected)]);
  assert(drawn.every(face=>!toneKeys.includes(face.color)));
  assert(result.meshFaces<=2*25**2);
  assert.equal(result.meshFaces,drawn.length);
  assert.equal(result.junctionCount,3);
  assert.deepEqual(draw(payload([...layers].reverse())).drawn,drawn);
});

test('nonoverlapping spots retain own color; shared edge shows a blended third color',()=>{
  const {drawn}=draw(payload([
    {phase:'autonomous',junctions:[{row:2,col:1,value:3}]},
    {phase:'driver',junctions:[{row:2,col:3,value:3}]},
  ]));
  const colors=new Set(drawn.map(face=>face.color));
  assert(colors.has(toneKeys[0]) && colors.has(toneKeys[1]));
  assert(colors.size>2);
});

test('mapped zero, absent, and present coverage are independent',()=>{
  const {drawn,result}=draw(payload([phase('autonomous',0),{phase:'driver',sampleCount:0},phase('endgame',2)]));
  assert.deepEqual(result.phases.map(p=>p.status),['zero','missing','positive']);
  assert.deepEqual([...new Set(drawn.map(face=>face.color))],[toneKeys[2]]);
  assert.equal(draw(payload([phase('autonomous',0)])).result.mode,'none');
  assert.equal(draw(payload([phase('autonomous',2)])).result.mode,'heat');
});

test('rejects duplicate phases, cross-unit junctions, mismatched units and bogus coverage',()=>{
  const auto=phase('autonomous',2);
  for(const data of [
    payload([auto,auto]),
    payload([auto],'points'),
    payload([{...auto,unit:'points'}]),
    payload([{...auto,sampleCount:null}]),
  ]) assert.equal(validateHeatOverlay(data,2022),null);
  const old=payload(undefined);
  old.heat.junctions=auto.junctions;
  assert.equal(draw(old).result.mode,'heat');
});
