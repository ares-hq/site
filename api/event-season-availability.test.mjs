import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

const code = await readFile(new URL('./event-season-availability.ts', import.meta.url), 'utf8');
const { parseEventSeasonCatalog, indexedEventSeasons, loadEventSeasonCatalog, normalizeCatalogEventCode } = await import(
  `data:text/javascript;base64,${Buffer.from(ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
  }).outputText).toString('base64')}`
);
const raw = JSON.parse(await readFile(new URL('../public/event-season-catalog.json', import.meta.url), 'utf8'));
const catalog = parseEventSeasonCatalog(raw);
const supported = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019];
const generatedAt = Date.parse(raw.generatedAt);

test('public snapshot covers each supported year with no truncated listings or corrupted masks', () => {
  assert.ok(catalog);
  assert.equal(catalog.years.length, supported.length);
  assert.ok(Object.keys(catalog.codes).length > 7000);
  for (const [bit, year] of catalog.years.entries()) {
    assert.equal(Object.values(catalog.codes).filter((mask) => mask & (1 << bit)).length, catalog.totals[year]);
  }
  assert.ok(Object.values(catalog.codes).every((mask) => Number.isSafeInteger(mask) && mask > 0 && mask <= 255));
});

test('exact Waterloo editions, no prefixes, normalize case and retain real legacy codes', () => {
  assert.deepEqual(indexedEventSeasons(catalog, ' caonwaq ', supported, generatedAt), {
    verified: [2026, 2025, 2024], incomplete: false, stale: false,
  });
  assert.deepEqual(indexedEventSeasons(catalog, 'CAONWA', supported, generatedAt).verified, []);
  assert.deepEqual(indexedEventSeasons(catalog, '2019INLT!', supported, generatedAt).verified, [2019]);
  assert.deepEqual(indexedEventSeasons(catalog, '63708118226.9929', supported, generatedAt).verified, [2019]);
  assert.equal(normalizeCatalogEventCode('a/../../b'), null);
});

test('partial and stale snapshots never infer a match in missing years', () => {
  const { '2025': removed, ...totals } = raw.totals;
  const partial = parseEventSeasonCatalog({ ...raw, totals });
  assert.deepEqual(indexedEventSeasons(partial, 'CAONWAQ', supported, generatedAt + 20 * 86400_000), {
    verified: [2026, 2024], incomplete: true, stale: true,
  });
  assert.equal(parseEventSeasonCatalog({ ...raw, years: [2025, 2025] }), null);
  assert.equal(parseEventSeasonCatalog('<!doctype html>'), null);
});

test('one same-origin asset request per page, sharing pending reads and recovering from failure', async (t) => {
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async (url, { signal }) => {
    assert.equal(url, '/event-season-catalog.json');
    assert.ok(signal instanceof AbortSignal);
    requests++;
    return { ok: requests > 1, json: async () => raw };
  });
  const failure = loadEventSeasonCatalog();
  assert.equal(failure, loadEventSeasonCatalog());
  await assert.rejects(failure);
  const success = loadEventSeasonCatalog();
  assert.equal(success, loadEventSeasonCatalog());
  assert.ok(await success);
  assert.equal(loadEventSeasonCatalog(), success);
  assert.equal(requests, 2);
});

test('destination reports only link verified exact current-season codes, not generic labels or stale catalogs', async () => {
 const { verifiedDestinationCode } = await import(
   `data:text/javascript;base64,${Buffer.from(ts.transpileModule(code, {
     compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
   }).outputText).toString('base64')}`);
 assert.equal(verifiedDestinationCode(catalog,2026,'USAZGLQ2','USAZCMP',generatedAt),'USAZCMP');
 assert.equal(verifiedDestinationCode(catalog,2026,'USAZGLQ2','FIRST Championship & Premier Events',generatedAt),null);
 assert.equal(verifiedDestinationCode(catalog,2026,'USAZGLQ2','USAZGLQ2',generatedAt),null);
 assert.equal(verifiedDestinationCode(catalog,2026,'USAZGLQ2','UNKNOWN',generatedAt),null);
 assert.equal(verifiedDestinationCode(catalog,2026,'USAZGLQ2','USAZCMP',generatedAt+20*86400_000),null);
});
