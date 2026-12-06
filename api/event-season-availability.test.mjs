import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

const code = await readFile(new URL('./event-season-availability.ts', import.meta.url), 'utf8');
const { eventSeasonStatus, verifyEventSeasons } = await import(
  `data:text/javascript;base64,${Buffer.from(ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
  }).outputText).toString('base64')}`
);

test('requires exact event code and does not mistake malformed data for absence', () => {
  assert.equal(eventSeasonStatus({ events: [{ code: 'cnsHq2' }] }, 'CNSHQ2'), 'present');
  assert.equal(eventSeasonStatus({ events: [{ code: 'CNSHQ20' }, { code: 'SHMHUA' }] }, 'CNSHQ2'), 'absent');
  assert.equal(eventSeasonStatus({ events: [] }, 'CNSHQ2'), 'absent');
  assert.equal(eventSeasonStatus({ events: [{ name: 'Shanghai' }] }, 'CNSHQ2'), 'unavailable');
  assert.equal(eventSeasonStatus({ message: 'rate limited' }, 'CNSHQ2'), 'unavailable');
});

test('uses bounded exact metadata calls; caches results but allows manual failure retries', async (t) => {
  let inFlight = 0, peak = 0;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (raw) => {
    const url = new URL(raw);
    assert.equal(url.searchParams.get('eventCode'), 'CNSHQ2');
    assert.match(url.pathname, /^\/functions\/v1\/first\/\d{4}\/events$/);
    const year = Number(url.pathname.split('/').at(-2));
    calls.push(year);
    inFlight++;
    peak = Math.max(peak, inFlight);
    await new Promise((done) => setTimeout(done, 5));
    inFlight--;
    if (year === 2023) return { ok: false, status: 503 };
    return { ok: true, json: async () => ({ events: year === 2025 ? [{ code: 'CNSHQ2' }] : [] }) };
  });
  const years = [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2025];
  assert.deepEqual(await verifyEventSeasons('cnshq2', years), {
    2019: 'absent', 2020: 'absent', 2021: 'absent', 2022: 'absent',
    2023: 'unavailable', 2024: 'absent', 2025: 'present',
  });
  assert.equal(calls.length, 7);
  assert.equal(peak, 3);
  await verifyEventSeasons('CNSHQ2', years);
  assert.equal(calls.length, 8);
  assert.equal(calls.at(-1), 2023);
  assert.deepEqual(await verifyEventSeasons('../not-an-event', years), {});
  assert.equal(calls.length, 8);
});
