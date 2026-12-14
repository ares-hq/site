import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as model from '../public/vision-scout/youtube-model.mjs';

const replay='https://youtu.be/dLhuBx1LJIA';
const ui=await readFile(new URL('../public/vision-scout/youtube.mjs',import.meta.url),'utf8');
const html=await readFile(new URL('../public/vision-scout/index.html',import.meta.url),'utf8');
const runUI=new Function('document','location',...Object.keys(model),ui.replace(/^import .*;\n/,''));

function prefill(at){
  const elements=new Map();
  const document={getElementById(id){
    assert.match(html,new RegExp('id="'+id+'"'));
    if(!elements.has(id))elements.set(id,{value:'',hidden:true,handlers:{},addEventListener(key,fn){this.handlers[key]=fn;},replaceChildren(){}});
    return elements.get(id);
  }};
  runUI(document,{search:'?'+new URLSearchParams({youtube:replay+'?t='+at})},...Object.values(model));
  return id=>elements.get(id);
}

test('replay links retain offsets through 24 hours independently of review bounds',()=>{
  for(const at of [0,150,43195,43196,43200,72000,86400]){
    assert.equal(model.youtubeSource(replay+'?t='+at).start,at);
    const $=prefill(at);
    $('yt-play').handlers.click();
    assert.equal(new URL($('yt-player').src).searchParams.get('start'),String(at));
    assert.equal($('yt-range-note').hidden,at<=43195);
    if(at>43195){
      assert.equal($('yt-start').value,'');
      assert.equal($('yt-end').value,'');
      $('yt-start').value='100';
      $('yt-end').value='200';
      $('yt-play').handlers.click();
      assert.equal(new URL($('yt-player').src).searchParams.get('start'),String(at));
    }
  }
});

test('the first 12 hours and five-second minimum still limit provider analysis',()=>{
  assert.deepEqual(model.proposedReviewWindow(43195),{start:43195,end:43200});
  assert.equal(model.proposedReviewWindow(43196),null);
  assert.equal(model.reviewInput({url:replay,start:43200,end:43220}),null);
  for(const at of [0,100,43195]){
    const bounds=model.proposedReviewWindow(at);
    assert.ok(model.reviewInput({url:replay,...bounds}));
  }
});
