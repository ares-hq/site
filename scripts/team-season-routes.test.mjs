import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../api/utils/seasons.tsx', import.meta.url), 'utf8');
const js = ts.transpile(source, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
const { SUPPORTED_YEARS, routeFromSeason, seasonFromRoute } = await import(
  'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
);

test('season navigation opens the matching team dashboard for every supported year', () => {
  for (const year of SUPPORTED_YEARS) {
    const segment = routeFromSeason(year);
    const page = readFileSync(new URL('../app/dashboards/' + segment + '.tsx', import.meta.url), 'utf8');
    assert.match(page, new RegExp('<DashboardTemplate\\s+seasonYear=\\{' + year + '\\}'), year + ' opens ' + segment);
    assert.equal(seasonFromRoute('/dashboards/' + segment + '?teamnumber=8565'), year);
  }
});

test('existing historical dashboard URLs continue to represent their original seasons', () => {
  assert.equal(routeFromSeason(2020), 'gameChangers');
  assert.equal(routeFromSeason(2021), 'forward');
});
