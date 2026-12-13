import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';

const resolver = registerHooks({ resolve(spec, context, next) {
  return next(spec === '../components/scouting/match-watch/model' || spec === '../components/templates/event-list-filters' ? spec + '.ts' : spec, context);
} });
const { selectRegionTournaments } = await import('./region-events.ts');
resolver.deregister();

const area = { subdivision: 'TN', country: 'USA' };
const tournament = (code, start, patch = {}) => ({
  code, name: code, type: '2', stateprov: 'TN', country: 'USA', timezone: 'America/Chicago',
  dateStart: start, dateEnd: start, ...patch,
});

test('local tournaments use venue geography and dates, not away results or kickoff', () => {
  const now = new Date('2026-12-13T02:00:00Z'); // Dec 12 in the venue's timezone.
  const events = [
    tournament('Later','2027-02-01'),tournament('Next','2027-01-23'),
    tournament('Today','2026-12-12'),tournament('Recent','2026-12-11'),
    tournament('Older','2026-12-03'),tournament('Kickoff','2026-09-12',{type:'12'}),
    tournament('OtherCountry','2027-01-01',{country:'India'}),
    tournament('Away','2026-12-11',{stateprov:'AL'}),
    tournament('Next','2027-01-23'),tournament('Malformed','bad-date'),
  ];
  const { upcoming, recent } = selectRegionTournaments({events},area,now);
  assert.deepEqual(upcoming.map(event => event.eventCode), ['Today','Next','Later']);
  assert.deepEqual(recent.map(event => event.eventCode), ['Recent','Older']);
  assert.equal(upcoming[0].state, 'scheduled now');
  assert.throws(() => selectRegionTournaments({},area,now));
});
