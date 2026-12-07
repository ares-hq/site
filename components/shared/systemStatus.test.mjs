import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { advisoryView, aresOverall, CLOUDFLARE_STATUS, probeAresSite, probeHost, providerViews, readCloudflare,
  recordAdvisory, sessionHistory, STALE_MS } from './systemStatus.ts';

const empty={result:null,checkedAt:null,lastSuccess:null};
const local='https://dot.ares-bot.com';
const marker=readFileSync(new URL('../../public/ares-health.txt',import.meta.url),'utf8');
const summary={
  status:{indicator:'minor',description:'Partially Degraded Service'},
  components:[
    {id:'vgxj684rcw7t',name:'Pages',status:'operational'},
    {id:'dp8ppfycqxcs',name:'Authoritative DNS',status:'operational'},
    {id:'y98zlwj1d7zh',name:'Tunnel',status:'operational'},
    {id:'5wnz34mhfhrk',name:'CDN/Cache',status:'operational'},
    {id:'feedback-portal',name:'Unrelated component',status:'major_outage'},
  ],
};

test('reported global partial degradation leaves checked ARES healthy and each local check at 100%',async()=>{
  const advisory=await readCloudflare(async(url)=>{
    assert.equal(url,CLOUDFLARE_STATUS);
    return Response.json(summary);
  });
  const site=await probeAresSite(local,async(url,options)=>{
    assert.equal(url,local+'/ares-health.txt');
    assert.equal(options.redirect,'error');
    assert.equal(options.mode,'same-origin');
    return new Response(marker);
  });
  const opaque=await probeHost('https://api.ares-bot.com',async(_,options)=>{
    assert.equal(options.redirect,'manual');
    return {type:'opaque',ok:false};
  });
  const now=700_000;
  const state=recordAdvisory(empty,advisory,now);
  assert.deepEqual(advisoryView(state,now),{label:'Advisory',detail:'Partially Degraded Service'});
  assert.deepEqual(providerViews(state,now).map(row=>row.label),Array(4).fill('Operational'));
  assert.equal(aresOverall([site,opaque,opaque].map(probe=>({...probe,lastChecked:now})),now).health,'operational');
  assert.deepEqual(sessionHistory([],site.health),[true]);
});

test('site rejects wrong content and HTTP errors, and handles network errors without calling it a provider outage',async()=>{
  assert.equal((await probeAresSite(local,async()=>new Response('<html>Proxy error</html>'))).health,'down');
  assert.equal((await probeAresSite(local,async()=>new Response(marker,{status:503}))).health,'down');
  assert.equal((await probeAresSite(local,async()=>{throw new TypeError('Offline');})).health,'down');
  assert.equal((await probeAresSite('http://localhost',async()=>{assert.fail('HTTP not measured');})).health,'unknown');
  assert.equal((await probeHost('https://studio.ares-bot.com',async()=>({type:'opaqueredirect',ok:false}))).health,'operational');
  assert.equal((await probeHost('https://studio.ares-bot.com',async()=>new Response('',{status:502}))).health,'down');
  assert.deepEqual(sessionHistory([true],'down'),[true,false]);
  assert.deepEqual(sessionHistory([true],'unknown'),[true]);
});

test('errors and stale Cloudflare states never claim healthy components or affect the local status',async()=>{
  const good=await readCloudflare(async()=>Response.json(summary));
  const bad=await readCloudflare(async()=>{throw new TypeError('Blocked by CORS');});
  const now=900_000;
  const state=recordAdvisory(recordAdvisory(empty,good,now-1),bad,now);
  assert.deepEqual(advisoryView(state,now),{label:'Feed unavailable',detail:'Status feed unavailable. Last known: Partially Degraded Service'});
  assert(providerViews(state,now).every(row=>row.label==='Not reported'));
  assert(providerViews(state,now+STALE_MS+1).every(row=>row.label==='Stale'));
  assert.equal(advisoryView(state,now+STALE_MS+1).label,'Stale feed');
  const healthy=[{health:'operational',lastChecked:now}];
  assert.equal(aresOverall(healthy,now).health,'operational');
  assert.equal(aresOverall(healthy,now+STALE_MS+1).health,'unknown');
});

test('only exact provider components are shown; missing and unknown names do not turn green',async()=>{
  const data={...summary,components:[
    {id:'vgxj684rcw7t',name:'Different product',status:'operational'},
    {id:'y98zlwj1d7zh',name:'Tunnel',status:'partial_outage'},
    {id:'5wnz34mhfhrk',name:'CDN/Cache',status:'undefined_status'},
  ]};
  const report=await readCloudflare(async()=>Response.json(data));
  assert.deepEqual(providerViews(recordAdvisory(empty,report,1),1).map(row=>row.label),
    ['Not reported','Not reported','Partial outage','Not reported']);
});
