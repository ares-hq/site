import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('./event-registration-roster.ts', import.meta.url), 'utf8');
const { readEventRegistration, retainRosterOnIncompleteRefresh } = await import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText).toString('base64')}`);

const page = (teams, total = teams.length, current = 1, pages = 1) => ({
  teams, teamCountTotal: total, teamCountPage: teams.length, pageCurrent: current, pageTotal: pages,
});

test('registered teams are independent of scores and the existing first response does not issue another request', async () => {
  const roster = await readEventRegistration(page([
    { teamNumber: 16126, nameShort: '  Equipo  ', displayLocation: ' Mexico City, Mexico ' },
    { teamNumber: 6584, nameShort: 'Rhinos ', nameFull: 'Long Rhinos', city: 'Mexico City', country: 'Mexico' },
    { teamNumber: 9342, nameShort: '', nameFull: ' Full name ' },
    { teamNumber: 9823, nameShort: null },
  ]), async () => assert.fail('single page already available'));
  assert.deepEqual(roster, {
    status: 'listed', total: 4,
    teams: [
      { number: 6584, name: 'Rhinos', location: 'Mexico City, Mexico' },
      { number: 9342, name: 'Full name' },
      { number: 9823, name: 'Team 9823' },
      { number: 16126, name: 'Equipo', location: 'Mexico City, Mexico' },
    ],
  });
  assert.ok(roster.teams.every((team) => !('opr' in team) && !('played' in team)));
});

test('verified empty is not an unavailable, corrupt, or incomplete response', async () => {
  assert.deepEqual(await readEventRegistration(page([], 0, 1, 0)), { status: 'empty', total: 0, teams: [] });
  assert.deepEqual(await readEventRegistration(page([], 0, 0, 0)), { status: 'empty', total: 0, teams: [] });
  assert.deepEqual(await readEventRegistration({ teams: [] }), { status: 'unavailable', total: null, teams: [] });
  assert.deepEqual(await readEventRegistration({ teams: [], teamCountTotal: null }), { status: 'unavailable', total: null, teams: [] });
  assert.deepEqual(await readEventRegistration(null), { status: 'unavailable', total: null, teams: [] });
  assert.equal((await readEventRegistration({ teams: [null] })).status, 'partial');
  assert.equal((await readEventRegistration(page([], 5))).status, 'partial');
  assert.equal((await readEventRegistration(page([], 0, 3, 3))).status, 'unavailable');
});

test('fetches remaining official pages only when needed and safely labels paging failures', async () => {
  const first = page([{ teamNumber: 10 }], 3, 1, 3);
  const requested = [];
  const roster = await readEventRegistration(first, async (num) => {
    requested.push(num);
    return page([{ teamNumber: num * 10 }], 3, num, 3);
  });
  assert.deepEqual(requested, [2, 3]);
  assert.equal(roster.status, 'listed');
  assert.deepEqual(roster.teams.map((team) => team.number), [10, 20, 30]);

  const blocked = await readEventRegistration(first, async () => first);
  assert.equal(blocked.status, 'partial');
  assert.equal(blocked.total, 3);
  assert.deepEqual(blocked.teams.map((team) => team.number), [10]);

  const duplicate = await readEventRegistration(first, async (num) => page([{ teamNumber: 10 }], 3, num, 3));
  assert.equal(duplicate.status, 'partial');
  assert.equal(duplicate.teams.length, 1);
});

test('a partial or failed refresh cannot erase the last full roster, but a verified replacement can', async () => {
  const full = await readEventRegistration(page([{ teamNumber: 10 }, { teamNumber: 20 }]));
  const partial = await readEventRegistration(page([{ teamNumber: 10 }], 2));
  const empty = await readEventRegistration(page([], 0, 1, 0));
  const unavailable = await readEventRegistration(null);
  assert.equal(retainRosterOnIncompleteRefresh(full, partial), true);
  assert.equal(retainRosterOnIncompleteRefresh(full, unavailable), true);
  assert.equal(retainRosterOnIncompleteRefresh(full, null), true);
  assert.equal(retainRosterOnIncompleteRefresh(full, await readEventRegistration({ teams: [] })), true);
  assert.equal(retainRosterOnIncompleteRefresh(full, empty), false);
  assert.equal(retainRosterOnIncompleteRefresh(full, await readEventRegistration(page([{ teamNumber: 10 }]))), false);
  assert.equal(retainRosterOnIncompleteRefresh(null, partial), false);
  assert.equal(retainRosterOnIncompleteRefresh(partial, partial), false);
  assert.equal(retainRosterOnIncompleteRefresh(partial, unavailable), true);
});
