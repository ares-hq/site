import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source = await readFile(new URL('../public/field/seasons-later.js', import.meta.url));
const {scenes} = await import(`data:text/javascript;base64,${source.toString('base64')}`);
const scene = scenes[2026];

function descriptor(setup) {
  const faces=[], orbs=[], bars=[];
  const color=(prefix)=>[prefix+'Shell',prefix+'Trim',prefix+'Shade'];
  scene.build({
    face:(...args)=>faces.push(args), box:()=>{}, rect:()=>{}, bar:(...args)=>bars.push(args),
    orb:(...args)=>orbs.push(args),
    palette:{red:color('red'),blue:color('blue'),gold:color('gold')},
  },{setup});
  return {faces,orbs,bars};
}

test('BioBuzz uses FOUR Flowers, 11-inch three-sided Loading Zones and two Alliance Areas',()=>{
  const {faces,bars}=descriptor(false);
  assert.equal(bars.filter((args)=>args[2]===1.052).length,16);
  for(const [side,color] of [[-1,'redTrim'],[1,'blueTrim']]) {
    const tape=faces.filter(([pts,paint])=>pts.every(p=>p[1]===.18)&&paint===color);
    assert.equal(tape.length,7); // 3 loading, 1 garden, 3 alliance
    assert.equal(tape.filter(([pts])=>pts.some(([x])=>Math.abs(x)>72)).length,3);
    assert.ok(tape.flatMap(([pts])=>pts).every(([x])=>Math.sign(x)===side));
  }
  assert.equal(scene.heatAnchors.hive.blue[0]-scene.heatAnchors.hive.red[0],25.5);
});

test('standard start pieces never bleed into a scored-match board',()=>{
  const {orbs}=descriptor(true);
  assert.equal(orbs.filter(([, ,kind])=>kind==='POLLEN').length,24);
  for(const kind of ['RED_NECTAR','BLUE_NECTAR']) {
    assert.equal(orbs.filter(([, ,item])=>item===kind).length,8);
    const hive=orbs.filter(([[,y],,item])=>item===kind&&y>45);
    assert.equal(hive.length,3);
    assert.ok(hive.every(([[x,,z]])=>kind==='RED_NECTAR'?x<0&&z>0:x>0&&z<0));
  }
  assert.deepEqual(descriptor(false).orbs,[]);
});
