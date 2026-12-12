import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkApi, checkStudio, onRequest } from '../functions/api/service-status.js';

test('checks a single current-season row with anonymous credentials, not a sign-in', async()=>{
  const t = new Date('2027-01-01T00:00:00Z');
  const result=await checkApi(async(url,options)=>{
    assert.equal(url, 'https://api.ares-bot.com/rest/v1/season_2026?select=teamNumber&limit=1');
    assert.equal(options.method,'GET');
    assert.equal(options.redirect,'manual');
    assert.match(options.headers.authorization,/^Bearer /);
    return Response.json([{teamNumber:19666}]);
  },t);
  assert.equal(result.health,'operational');
  assert.equal(result.detail,'Read a public team record');
});

test('API 5xx is failure, access denial, broken content and network errors are unknown', async()=>{
  assert.equal((await checkApi(async()=>new Response(null,{status:502}))).health,'down');
  for(const fixture of [
    async()=>new Response(null,{status:403}),
    async()=>new Response('<html>Proxy block</html>',{headers:{'content-type':'text/html'}}),
    async()=>Response.json([{teamNumber:'22087'}]),
    async()=>Response.json([{teamNumber:22, ignored:'x'.repeat(1200)}]),
    async()=>{throw new Error('Network not accessible');},
  ]) assert.equal((await checkApi(fixture)).health,'unknown');
});

test('Studio sign-in responses are reachable without following auth redirects', async()=>{
  for(const response of [
    ()=>new Response(null,{status:403}),
    ()=>new Response(null,{status:302,headers:{location:'https://aresbot.cloudflareaccess.com/cdn-cgi/access/login/studio.ares-bot.com'}}),
  ]) {
    const result=await checkStudio(async(url,options)=>{
      assert.equal(url,'https://studio.ares-bot.com/');
      assert.equal(options.redirect,'manual');
      assert.equal(options.headers, undefined);
      return response();
    });
    assert.equal(result.health,'operational');
    assert.match(result.detail,/requires access/);
  }
  assert.equal((await checkStudio(async()=>new Response(null,{status:502}))).health,'down');
  assert.equal((await checkStudio(async()=>new Response(null,{status:302,headers:{location:'https://unrelated.example/elsewhere'}}))).health,'unknown');
});

test('endpoint refuses non-GET methods and does not probe destinations from input', async()=>{
  const response=await onRequest({request:new Request('https://dot.ares-bot.com/api/service-status',{method:'POST'})});
  assert.equal(response.status,405);
  assert.equal(response.headers.get('allow'),'GET');
});

test('GET emits a versioned summary from the two fixed upstream destinations', async()=>{
  const originals = globalThis.fetch;
  const paths = [];
  globalThis.fetch = async(url) => {
    paths.push(new URL(url).hostname);
    return new URL(url).hostname === 'api.ares-bot.com'
      ? Response.json([{teamNumber:22087}])
      : new Response(null,{status:403});
  };
  try {
    const response = await onRequest({request:new Request('https://dot.ares-bot.com/api/service-status?url=https://unrelated.example')});
    assert.equal(response.status,200);
    assert.equal(response.headers.get('cache-control'),'no-store');
    const report=await response.json();
    assert.equal(report.version,1);
    assert.equal(report.api.health,'operational');
    assert.equal(report.studio.health,'operational');
    assert.deepEqual(paths,['api.ares-bot.com','studio.ares-bot.com']);
  } finally { globalThis.fetch=originals; }
});
