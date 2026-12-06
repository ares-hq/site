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

test('draws all phase colors on one field with a shared intensity scale',()=>{
  const {drawn,result}=draw(payload(names.map((name,i)=>phase(name,3**i))));
  assert.equal(result.mode,'heat-compare');
  const peaks=toneKeys.map(tone=>Math.max(...drawn.filter(x=>x.color===tone).flatMap(x=>x.alpha)));
  assert(peaks[0]>0 && peaks[0]<peaks[1] && peaks[1]<peaks[2] && peaks[2]<=.53);
  assert(result.meshFaces<=3*2*17**2);
  assert.equal(result.meshFaces,drawn.length);
  assert.equal(result.junctionCount,3);
  const offsets=toneKeys.map(tone=>Math.min(...drawn.filter(x=>x.color===tone).flatMap(x=>x.points.map(p=>p[1]))));
  assert(offsets[0]<offsets[1] && offsets[1]<offsets[2]);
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
