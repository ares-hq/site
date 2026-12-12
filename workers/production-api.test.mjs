import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './production-api.mjs';

const origin = 'https://ares-bot.com';
const endpoint = origin + '/api/feedback';

test('checks the production schema without reading private submissions', async () => {
  const actual = [];
  const env = {ARES_FEEDBACK: {prepare(sql) { actual.push(sql); return { all: async()=>({results:[]}) }; }}};
  const response = await worker.fetch(new Request(endpoint, {method:'HEAD'}), env);
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('x-ares-feedback'), 'ready');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(actual, ['SELECT id FROM feedback LIMIT 0']);
  assert.equal((await worker.fetch(new Request(endpoint, {method:'HEAD'}), {})).status, 503);
});

test('accepts same-origin production submissions only; cannot list feedback', async () => {
  let binds;
  const env = {ARES_FEEDBACK: {prepare() { return {bind(...args){binds=args; return {run:async()=>({meta:{changes:1}})};}}; }}};
  const data = {id:'11111111-1111-4111-a111-111111111111',category:'feedback',message:'Test payload',website:''};
  const submit = (source) => worker.fetch(new Request(endpoint, {method:'POST',headers:{origin:source,'content-type':'application/json'},body:JSON.stringify(data)}),env);
  assert.equal((await submit('https://dot.ares-bot.com')).status,403);
  assert.equal(binds,undefined);
  assert.equal((await submit(origin)).status,201);
  assert.deepEqual(binds.slice(0,3),[data.id,data.category,data.message]);
  assert.equal((await worker.fetch(new Request(endpoint),env)).status,405);
  assert.equal((await worker.fetch(new Request('https://dot.ares-bot.com/api/feedback',{method:'HEAD'}),env)).status,404);
});

test('routes authorized paths and lets practice suffixes fall through', async () => {
  const suffix = origin + '/api/practice-schedule-other?a=1';
  const old=globalThis.fetch;
  globalThis.fetch=async request => {
    assert.equal(request.url,suffix);
    return new Response('original host');
  };
  try {
    assert.equal((await worker.fetch(new Request(origin + '/api/practice-schedule?year=2026&code=**'),{})).status,400);
    assert.equal((await worker.fetch(new Request(origin + '/api/service-status',{method:'POST'}),{})).status,405);
    assert.equal(await (await worker.fetch(new Request(suffix),{})).text(),'original host');
  } finally { globalThis.fetch=old; }
});
