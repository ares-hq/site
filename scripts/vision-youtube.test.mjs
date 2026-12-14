import assert from 'node:assert/strict';
import {test} from 'node:test';
import {youtubeSource,reviewInput,verifiedShape} from '../public/vision-scout/youtube-model.mjs';
import {onRequest} from '../functions/api/vision-youtube.js';
const id='GNxVbWImYI0', url='https://www.youtube.com/watch?v='+id, code='a'.repeat(29), host='https://dot.ares-bot.com';
const world={VISION_SCOUT_YOUTUBE_ENABLED:'1',VISION_GEMINI_API_KEY:'mock-server-key',VISION_SCOUT_REVIEW_CODE:code,
  VISION_SCOUT_QUOTA:{prepare:()=>({bind:()=>({first:async()=>({used:1})})})}};
const input={url,start:60,end:100};
const req=(value=input, headers={}, origin=host, hostname=host)=>new Request(hostname+'/api/vision-youtube',{
  method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Vision-Review-Code':code,...headers},body:JSON.stringify(value)
});
test('allows exact HTTPS YouTube URLs and timestamps, canonicalizes before provider',()=>{
  assert.deepEqual(youtubeSource('https://youtu.be/'+id+'?t=1m3s&si=no'),{id,url,start:63});
  for(const x of ['http://youtu.be/'+id,'https://youtu.be.evil.test/'+id,'https://user@youtube.com/watch?v='+id,'https://youtube.com/redirect?v='+id,'https://youtube.com/watch?v='+id+'&v='+id]) assert.equal(youtubeSource(x),null);
  assert.equal(reviewInput({...input,end:241}),null);
  assert.equal(reviewInput({...input,end:64}),null);
});
test('rejects invalid timestamps and fields, preserves unknown alliances, and does not report occluded field',()=>{
  const payload={status:'completed',steps:[{type:'model_output',content:[{type:'text',text:JSON.stringify({visibility:'partial',moments:[
    {offset:40,action:'Pickup',alliance:'Unknown',evidence:'A robot collects a piece.'},
    {offset:41,action:'Defense',alliance:'Blue',evidence:'Invalid.'},
    {offset:3,action:'Scoring attempt',alliance:'Team 14584',evidence:'Rejected.'},
  ]})}]}]};
  assert.deepEqual(verifiedShape(payload,input),{visibility:'partial',notes:[{at:100,action:'Pickup',alliance:'Unknown',evidence:'A robot collects a piece.'}]});
  assert.deepEqual(verifiedShape({output_text:'{"visibility":"not_visible","moments":[{}]}'},input),{visibility:'not_visible',notes:[]});
  assert.equal(verifiedShape({status:'failed',output_text:'{}'},input),null);
});
test('does not enable without all private bindings and never allows the main site',async()=>{
  assert.equal((await onRequest({request:req(),env:{}})).status,503);
  assert.equal((await onRequest({request:req(input,{},host,'https://ares-bot.com'),env:world})).status,503);
  assert.equal((await onRequest({request:req(input,{},'https://other.example'),env:world})).status,403);
  assert.equal((await onRequest({request:req(input,{'X-Vision-Review-Code':'b'.repeat(29)}),env:world})).status,403);
  assert.equal((await onRequest({request:req({...input,padding:'z'.repeat(2480)}),env:world})).status,400);
  const capped={...world,VISION_SCOUT_QUOTA:{prepare:sql=>{
    assert.ok(sql.includes('WHERE used<8')); return {bind:()=>({first:async()=>null})};
  }}};
  assert.equal((await onRequest({request:req(),env:capped})).status,429);
});
test('submits one clipped Google video input and never sends the access code or raw video',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async (target, options)=>{
    assert.equal(target,'https://generativelanguage.googleapis.com/v1/interactions');
    assert.equal(options.headers['x-goog-api-key'],'mock-server-key');
    const body=JSON.parse(options.body);
    assert.equal(body.store,false);assert.ok(!options.body.includes(code));
    assert.deepEqual(body.input[0],{type:'video',uri:url,processing:{type:'static',start_offset:'60s',end_offset:'100s',fps:2,content_layers:['frames']}});
    return Response.json({status:'completed',steps:[{type:'model_output',content:[{type:'text',text:'{"visibility":"clear","moments":[{"offset":9,"action":"Pickup","alliance":"Red","evidence":"A robot collects a piece."}]}'}]}]});
  });
  const response=await onRequest({request:req(),env:world});
  assert.equal(response.status,200);assert.equal(mock.mock.callCount(),1);
  const result=await response.json();assert.equal(result.notes[0].at,69);assert.match(result.source,/not official/);
});

