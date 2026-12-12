import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRanked, registrationTeamRow, rememberEventRegistrations, seasonMetric, verifiedEventRegistrations, withUnrankedRegistrations } from './registration-rankings.ts';
import { parseRegisteredEvents } from './official-team.ts';

test('FIRST memberships cover scheduled and past events; upcoming-only behavior remains available', () => {
  const fixture = { events: [
    { code: 'PAST', dateStart: '2026-10-09T00:00:00', dateEnd: '2026-10-09T00:00:00' },
    { code: 'OPEN', dateStart: '2026-12-10T00:00:00', dateEnd: '2026-12-10T00:00:00', timezone: 'America/Phoenix' },
    { code: 'FUTURE', dateStart: '2026-12-12T00:00:00' },
    { code: 'future', dateStart: '2026-12-12T00:00:00' },
  ] };
  const now = new Date('2026-12-10T20:00:00Z');
  assert.deepEqual(parseRegisteredEvents(fixture, now).map((event) => event.code.toUpperCase()), ['OPEN', 'FUTURE']);
  const [past, open, upcoming] = parseRegisteredEvents(fixture, now, true);
  assert.deepEqual([past.past, past.underway, open.underway, upcoming.underway], [true, false, true, false]);
});

test('score rows win by team number, registered rows are searchable and have no inferred numeric stats', () => {
  const ranked = { teamNumber: 15, teamName: 'Scored', overallRank: 1, overallOPR: 0, penaltyRank: 0 };
  const unranked = { number: 14584, name: 'Pioneer 327', location: 'Tucson' };
  const [a, b, ...rest] = withUnrankedRegistrations([ranked],
    [{ number: 15, name: 'Duplicate' }, unranked, unranked], (team) => team.teamNumber, registrationTeamRow);
  assert.equal(a, ranked);
  assert.equal(b.teamName, 'Pioneer 327');
  assert.equal(b.teamNumber, 14584);
  assert.deepEqual(rest, []);
  assert.equal(seasonMetric(a, 'overall', 'opr'), 0);
  assert.equal(seasonMetric(b, 'overall', 'rank'), null);
  assert.equal(seasonMetric(b, 'overall', 'opr'), null);
  assert.equal(seasonMetric({ ...a, overallRank: 0 }, 'overall', 'opr'), null);
  for (const ascending of [true, false]) assert.equal(compareRanked(null, 5, ascending), 1);
  rememberEventRegistrations(2026, [unranked]);
  assert.deepEqual(verifiedEventRegistrations(2026), [unranked]);
  assert.deepEqual(verifiedEventRegistrations(2025), []);
});
