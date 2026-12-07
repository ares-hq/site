import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { buildHeatOverlay, heatSources, OVERLAY, validateHeatOverlay, validateOverlay } from '../../public/field/field-overlay.js';

const message = (season, fields = {}) => ({
  type: OVERLAY, context: 'heat', season,
  heat: { phase: 'driver', unit: 'count', sampleCount: 24, ...fields },
});

test('explicit all-off clears evidence without import/remount and cancels pending heat', async ()=>{
  const runtime = readFileSync(new URL('../../public/field/field.js',import.meta.url),'utf8');
  const handler = runtime.slice(runtime.indexOf('async function applyHeatEvidence'),runtime.indexOf('const applyScoring'));
  let complete;
  let imports=0, cleared=0, queued=0;
  const canvas = {dataset:{season:'2022',overlay:'heat'}};
  const context = {
    overlayRequest:0,canvas,parentWindow:{},
    clearMatchEvidence(){cleared++;},
    schedule(){queued++;},
    announceHeight(){},
    overlayModule(){imports++;return new Promise(resolve=>{complete=resolve;});},
  };
  const apply = vm.runInNewContext(handler+'\napplyHeatEvidence;',context);
  const pending=apply({season:2022,heat:{}});
  assert.equal(imports,1);
  await apply({season:2022,heat:null});
  complete({validateHeatOverlay(){assert.fail('stale overlay painted');}});
  await pending;
  assert.equal(imports,1);
  assert.equal(cleared,1);
  assert.equal(queued,1);
  assert.deepEqual(canvas.dataset,{season:'2022',overlay:'none'});
});

test('event iframe evidence never adds below-canvas height in ready, empty or error states', async ()=>{
  const runtime = readFileSync(new URL('../../public/field/field.js',import.meta.url),'utf8');
  const handler = runtime.slice(runtime.indexOf('async function applyHeatEvidence'),runtime.indexOf('const applyScoring'));
  const heatEvidence={hidden:true};
  const box={hidden:true,textContent:'',replaceChildren(){}};
  let mode='heat', fail=false;
  const context={
    embed:true, overlayRequest:0, canvas:{dataset:{season:'2022'}}, parentWindow:{}, heatEvidence,
    heatLegend:box, heatSummary:box, faces:[], overlayFaces:[], overlayToggle:{}, geometry:{}, sceneHeatAnchors:{},
    schedule(){}, announceHeight(){}, clearMatchEvidence(){heatEvidence.hidden=true;}, postToParent(){}, console:{error(){}},
    document:{createElement(){return {style:{setProperty(){}}};}},
    async overlayModule(){if(fail) throw new Error('load failed'); return {
      validateHeatOverlay(){return {unit:'count',phase:'driver'};},
      buildHeatOverlay(){return {mode,phases:[]};},
    };},
  };
  const apply=vm.runInNewContext(handler+'\napplyHeatEvidence;',context);
  await apply({season:2022,heat:{}});
  assert.equal(context.canvas.dataset.overlay,'heat');
  assert.equal(heatEvidence.hidden,true);
  mode='none';
  await apply({season:2022,heat:{}});
  assert.equal(context.canvas.dataset.overlay,'none');
  assert.equal(heatEvidence.hidden,true);
  fail=true;
  await apply({season:2022,heat:{}});
  assert.equal(context.canvas.dataset.overlay,'unavailable');
  assert.equal(heatEvidence.hidden,true);
});

test('requires exact heat context, season, per-phase units, and bounded numeric evidence', () => {
  assert.equal(validateHeatOverlay(message(2022), 2023), null);
  assert.equal(validateHeatOverlay({ ...message(2022), context: 'match' }, 2022), null);
  for (const fields of [
    { phase: 'match' }, { phase: '__proto__' }, { unit: 'seconds' }, { sampleCount: -1 },
    { junctions: Array.from({ length: 26 }, () => ({ row: 0, col: 0, value: 1 })) },
    { junctions: [{ row: 0, col: 0, value: 1 }, { row: 0, col: 0, value: 2 }] },
    { junctions: [{ row: 1, col: 6, value: 1 }] },
    { junctions: [{ row: 1, col: 0, value: Infinity }] },
    { unit: 'points', junctions: [{ row: 1, col: 1, value: 1 }] },
    { areas: [{ fieldArea: 'hive', value: '1' }] },
    { areas: [{ fieldArea: '<hive>', value: 1 }] },
    { areas: [{ fieldArea: 'hive', value: -1 }] },
  ]) assert.equal(validateHeatOverlay(message(2022, fields), 2022), null);
  assert.equal(validateHeatOverlay(message(2026, { junctions: [{ row: 0, col: 0, value: 1 }] }),2026),null);
  assert.ok(validateOverlay({ type:OVERLAY, season:2022, phase:'final', junctions:[] },2022));
});

test('uses safe named mechanism coordinates and exact Power Play rows without putting scores on arbitrary points', () => {
  const mapped = validateHeatOverlay(message(2026, { areas:[
    { fieldArea:'hive', value:2, side:'red' }, { fieldArea:'hive', value:3, side:'blue' },
    { fieldArea:'flower', value:500 }, { fieldArea:'flower-red', value:1 },
  ] }),2026);
  const source = heatSources(mapped,{hive:{red:[-15,1],blue:[15,1]}});
  assert.equal(source.mappedAreaCount,3);
  assert.deepEqual(source.sources.map(({x,z})=>[x,z]),[[-15,1],[15,1],[-69,24]]);
  const exact = validateHeatOverlay(message(2022,{ junctions:[{row:0,col:4,value:1},{row:4,col:0,value:2}]}),2022);
  assert.deepEqual(heatSources(exact).sources.map(({x,z})=>[x,z]),[[48,-48],[-48,48]]);
});

test('emits bounded triangulated height and alpha, or plain geometry with no positive mapped evidence', () => {
  const results = [];
  const geometry = {heatFace(points,alphas,colors) { results.push({points,alphas,colors}); }};
  const noEvidence = validateHeatOverlay(message(2026,{ areas:[{fieldArea:'flower',value:100}]}),2026);
  assert.equal(buildHeatOverlay(geometry,noEvidence).mode,'none');
  assert.equal(results.length,0);
  const heat = validateHeatOverlay(message(2022,{
    phase:'autonomous', junctions:[{row:0,col:0,value:12},{row:4,col:3,value:2}],
  }),2022);
  const mesh = buildHeatOverlay(geometry,heat);
  assert.equal(mesh.mode,'heat');
  assert.ok(mesh.meshFaces > 30 && mesh.meshFaces <= 25*25*2);
  assert.equal(results.length,mesh.meshFaces);
  for (const triangle of results) {
    assert.equal(triangle.points.length,3);
    assert.ok(triangle.points.every(([x,y,z])=>Math.abs(x)<=71 && Math.abs(z)<=71 && y>=.34 && y<=9.84));
    assert.ok(triangle.alphas.every(alpha=>Number.isFinite(alpha) && alpha>=0 && alpha<=.8));
    assert.deepEqual(triangle.colors,[230,130,22]);
  }
  assert.ok(results.some(triangle=>triangle.alphas.some(alpha=>alpha>.77)));
  assert.ok(results.some(triangle=>triangle.alphas[0]!==triangle.alphas[1]));
});
