import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { onRequest } from '../functions/api/feedback.js';

const origin = 'https://dot.ares-bot.com';
const example = () => ({ id: crypto.randomUUID(), category: 'idea', message: 'Put the event dates beside the event name.', website: '' });

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('./preview-feedback-schema.sql', import.meta.url), 'utf8'));
  return {
    count: () => db.prepare('SELECT COUNT(*) n FROM feedback').get().n,
    env: {
      ARES_FEEDBACK: {
        prepare(sql) {
          const statement = db.prepare(sql);
          return { bind: (...values) => ({
            run: async () => ({ meta: statement.run(...values) }),
            first: async () => statement.get(...values),
          }) };
        },
      },
    },
  };
}

function send(body, env, overrides) {
  return onRequest({ env, request: new Request(origin + '/api/feedback', {
    method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json', Origin: origin }, ...overrides,
  }) });
}

test('same-origin feedback saves privately, retries are idempotent, and no read operation is public', async () => {
  const { env, count } = d1();
  const fixture = example();
  const accepted = await send(fixture, env);
  assert.equal(accepted.status, 201);
  assert.deepEqual(await accepted.json(), { received: true });
  assert.equal(accepted.headers.get('cache-control'), 'no-store');
  assert.equal((await send(fixture, env)).status, 200);
  assert.equal((await send({ ...fixture, message: 'A different suggestion with the same ID.' }, env)).status, 409);
  assert.equal(count(), 1);
  const read = await send(null, env, { method: 'GET', body: undefined });
  assert.equal(read.status, 405);
  assert.equal(read.headers.get('Allow'), 'POST');
});

test('rejects missing or foreign origin, unsupported body types, spam trap, and oversized payload', async () => {
  const { env, count } = d1();
  assert.equal((await send(example(), env, { headers: { 'Content-Type': 'application/json', Origin: 'https://example.org' } })).status, 403);
  assert.equal((await send(example(), env, { headers: { 'Content-Type': 'application/json' } })).status, 403);
  assert.equal((await send(example(), env, { headers: { 'Content-Type': 'text/plain', Origin: origin } })).status, 415);
  assert.equal((await send({ ...example(), website: 'https://bot.example' }, env)).status, 400);
  assert.equal((await send({ ...example(), category: 'advertising' }, env)).status, 400);
  assert.equal((await send({ ...example(), message: 'x'.repeat(9000) }, env)).status, 413);
  assert.equal(count(), 0);
});

test('burst cap bounds public writes and missing storage never returns success', async () => {
  const { env, count } = d1();
  for(let i = 0; i < 12; i++) assert.equal((await send(example(), env)).status, 201);
  assert.equal((await send(example(), env)).status, 429);
  assert.equal(count(), 12);
  assert.equal((await send(example(), {})).status, 503);
});
