import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exactTeamNumber, parseOfficialTeam, parseRegisteredEvents, publicTeamProfileFields } from './official-team.ts';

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


test('MINERVA keeps current official affiliation and rookie year; only older disclosed sponsorship is included', () => {
  // Public FIRST 2026 team row and ARES season history for exact #24809.
  const team = parseOfficialTeam({ teams: [{
    teamNumber: 24809, nameShort: 'MINERVA', nameFull: "The Prince Royal's College", schoolName: null,
    city: 'Muang', stateProv: '50', country: 'Thailand', rookieYear: 2023, website: null,
  }] }, 24809);
  assert.deepEqual(team.profile, { affiliation: "The Prince Royal's College", rookieYear: 2023 });
  const history = new Map([
    [2025, { teamNumber: 24809, founded: '2023', sponsors: ", The Prince Royal's College", website: 'None' }],
    [2024, { teamNumber: 24809, founded: '2023', sponsors: "DOW Thailand Group, The Prince Royal's College", website: 'N/A' }],
    [2023, { teamNumber: 24809, founded: '2023', sponsors: "DOW Thailand Group, The Prince Royal's College" }],
  ]);
  assert.deepEqual(publicTeamProfileFields(team, 2026, history), [
    { key: 'affiliation', label: 'Affiliation', value: "The Prince Royal's College" },
    { key: 'year', label: 'FTC rookie year', value: '2023' },
    { key: 'sponsors', label: 'Previously listed sponsors', value: "DOW Thailand Group, The Prince Royal's College", historicalSeason: 2024 },
  ]);
});

test('only public profile fields; never returns coach/contact values or unsafe links', () => {
  const teamNumber = 13178;
  const feed = (website) => ({ teams: [{
    teamNumber, nameShort: 'Team', nameFull: 'None', schoolName: 'N/A', rookieYear: 0,
    contactEmail: 'private@team.org', coachName: 'Unverified person', website,
  }] });
  for (const website of [
    'javascript:alert(1)', 'mailto:private@team.org', 'https://user:pw@team.org',
    'https://localhost', 'http://127.0.0.1/private', 'https://test.internal', 'None',
  ]) assert.equal(parseOfficialTeam(feed(website), teamNumber).profile, undefined);
  const team = parseOfficialTeam(feed('pchsrobotics.org'), teamNumber);
  assert.deepEqual(team.profile, { website: 'https://pchsrobotics.org/' });
  const fields = publicTeamProfileFields(team, 2026);
  assert.equal(fields.length, 1);
  assert.equal(fields[0].value, 'pchsrobotics.org');
});

test('historical profile uses only the exact team, never future seasons or placeholders', () => {
  const team = { teamNumber: 25000, teamName: 'Team', location: '' };
  const history = new Map([
    [2026, { teamNumber: 25000, website: 'future.org', founded: 2024 }],
    [2025, { teamNumber: 25001, website: 'notthesameteam.org', founded: 2023 }],
    [2024, { teamNumber: 25000, website: 'None', founded: 'N/A' }],
    [2023, { teamNumber: 25000, website: 'https://past.org/history', founded: '2022', sponsors: 'Contact coach@club.org' }],
  ]);
  assert.deepEqual(publicTeamProfileFields(team, 2025, history), [
    { key: 'year', label: 'Founding year listed', value: '2022', historicalSeason: 2023 },
    { key: 'website', label: 'Previously listed website', value: 'past.org', href: 'https://past.org/history', historicalSeason: 2023 },
  ]);
  assert.deepEqual(publicTeamProfileFields(team, 2025), []);
});
