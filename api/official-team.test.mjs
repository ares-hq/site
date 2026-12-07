import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exactTeamNumber, parseOfficialTeam, parseRegisteredEvents } from './official-team.ts';

test('exact lookup accepts a direct team number and rejects arbitrary terms', () => {
  for (const value of ['36582', '#36582', 'team 36582', 'Team #36582']) assert.equal(exactTeamNumber(value), 36582);
  for (const value of ['name', 'mx36582', '123 456', '0', '', '999999999999']) assert.equal(exactTeamNumber(value), null);
});

test('FIRST response must contain the exact team and may be empty', () => {
  const fixture = { teams: [{ teamNumber: 36582, nameShort: ' Eagles Robotics La Salle ', city: 'México' }] };
  assert.deepEqual(parseOfficialTeam(fixture, 36582), { teamNumber: 36582, teamName: 'Eagles Robotics La Salle', location: 'México' });
  assert.equal(parseOfficialTeam(fixture, 19666), null);
  assert.throws(() => parseOfficialTeam({ error: 'unavailable' }, 36582));
});

test('future and underway registrations use venue date, with no scoring fields', () => {
  const now = new Date('2026-12-09T02:00:00Z');
  const fixture = { events: [
    { code: 'MXCUQ', name: 'Mexico', dateStart: '2026-12-09T00:00:00', dateEnd: '2026-12-09T00:00:00', timezone: 'America/Mexico_City' },
    { code: 'now', dateStart: '2026-12-08', dateEnd: '2026-12-09', timezone: 'America/Mexico_City' },
    { code: 'past', dateStart: '2026-12-07', dateEnd: '2026-12-07' },
    { code: '../bad', dateStart: '2026-12-15' },
    { code: 'TBD' },
  ] };
  assert.deepEqual(parseRegisteredEvents(fixture, now), [
    { code: 'now', name: 'now', location: '', start: '2026-12-08', end: '2026-12-09', underway: true },
    { code: 'MXCUQ', name: 'Mexico', location: '', start: '2026-12-09', end: '2026-12-09', underway: false },
  ]);
  assert.throws(() => parseRegisteredEvents({}, now));
});
