import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldProjection, seed, track, rejectOverlap, frameStamp, cameraChanged, summarize, csv } from '../public/vision-scout/tracker.mjs';

const image=(cx,cy,twins=false,background=25)=>{
  const width=190,height=130,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const dx=x-cx,dy=y-cy;
    const D=Math.abs(dx)<12?dx:twins&&Math.abs(dx-30)<12?dx-30:null;
    const dot=D!==null&&Math.abs(dy)<10;
    const p=(y*width+x)*4;
    data[p]=dot?220+Math.round(D/2):background;
    data[p+1]=dot?((D+50)%6<3?46:114):background;
    data[p+2]=dot?((dy+50)%7<3?61:178):background;
    data[p+3]=255;
  }
  return {width,height,data};
};
const camera=fieldProjection([{x:10,y:10},{x:180,y:10},{x:180,y:120},{x:10,y:120}]);
test('projects perspective field corners and rejects crossed or degenerate inputs',()=>{
  const corners=[{x:25,y:30},{x:160,y:21},{x:177,y:113},{x:13,y:119}];
  const mapping=fieldProjection(corners);
  for(const [i,[x,y]] of [[0,0],[1,0],[1,1],[0,1]].entries()){
    const p=mapping(corners[i]);
    assert.ok(Math.abs(p.x-x)<1e-7&&Math.abs(p.y-y)<1e-7);
  }
  assert.equal(mapping({x:0,y:0}),null);
  assert.equal(fieldProjection([corners[0],corners[2],corners[1],corners[3]]),null);
});
test('follows a moving textured robot but does not retain identity across disappearance',()=>{
  let state=seed(image(72,60),{x:72,y:60},11);
  assert.ok(state);
  for(let i=1;i<=5;i++){
    state=track(image(72+4*i,60+2*i),state,camera);
    assert.ok(state,'frame '+i);
    assert.ok(Math.abs(state.x-(72+4*i))<=2);
    assert.ok(Math.abs(state.y-(60+2*i))<=2);
  }
  assert.equal(track(image(-50,-50),state,camera),null);
  assert.equal(seed(image(-50,-50),{x:72,y:60},11),null);
});
test('unlocks overlapping track claims and detects large camera edits without inferring scores',()=>{
  const a={x:72,y:65,radius:9},b={x:74,y:63,radius:9},c={x:102,y:80,radius:9};
  assert.deepEqual(rejectOverlap([a,b,c]),[null,null,c]);
  const before=frameStamp(image(72,60));
  assert.equal(cameraChanged(before,frameStamp(image(78,59))),false);
  assert.equal(cameraChanged(before,frameStamp(image(78,59,false,185))),true);
});
test('never joins reacquired, dropped, or out-of-window intervals',()=>{
  const result=summarize([
    {t:1,x:0,y:0,segment:1},{t:1.2,x:.1,y:0,segment:1},{t:1.4,x:.8,y:0,segment:2},
    {t:2,x:1,y:1,segment:2},{t:3,x:1,y:0,segment:3},
  ],1,2);
  assert.equal(result.count,4);assert.ok(Math.abs(result.length-.1)<1e-8);
  assert.ok(Math.abs(result.visible-.2)<1e-8);assert.equal(result.cells.get('15:15'),1);
  assert.equal(csv(['=SUM(1)','normal, quote"','1']).startsWith('"\'=SUM(1)"'),true);
});
