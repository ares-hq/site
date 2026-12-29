import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEventCalendar,
  dayKey,
  matchesEventDateScope,
  eventLocationKey,
  eventLocations,
  normalizeEventList,
  normalizeSearch,
  searchableEvent,
} from '../components/templates/event-list-filters.ts';

const events = normalizeEventList({
  events: [
    { code: 'USCASD-02', name: 'Pacific Qualifier', venue: 'Harbor School', city: 'San Diego', stateprov: 'CA', country: 'USA', dateStart: '2026-11-21T10:00:00+08:00' },
    { code: 'USNY-02', name: 'Empire Open', stateProv: 'NY', country: 'United States', city: 'New York' },
    { code: 'CATOR-2', name: 'Épreuve de Montréal', city: 'Montréal', stateprov: 'QC', country: 'Canada' },
    { code: 'GHOST1', name: 'TBD', venue: 'Bayside College', country: 'TBD' },
    { name: 'not an event' },
    null,
  ],
});

test('country aliases produce one location choice and states can be scoped to it', () => {
  assert.deepEqual(eventLocations(events, 'country'), [
    { value: 'canada', label: 'Canada' },
    { value: 'united states', label: 'United States' },
  ]);
  const usEvents = events.filter(({ country }) => eventLocationKey(country) === 'united states');
  assert.deepEqual(eventLocations(usEvents, 'region').map(({ value }) => value), ['ca', 'ny']);
});

test('can search across accent, event-code punctuation, and location without changing display text', () => {
  assert.ok(searchableEvent(events[0]).includes('uscasd02'));
  assert.ok(searchableEvent(events[0]).includes('harbor school'));
  assert.ok(searchableEvent(events[2]).includes('montreal'));
  assert.equal(normalizeSearch('  ÉPREUVE | USCASD–02  '), 'epreuve uscasd 02');
  assert.equal(events[2].name, 'Épreuve de Montréal');
});

test('keeps venue-local calendar date and tolerates missing geography or malformed rows', () => {
  assert.equal(events.length, 4);
  assert.equal(dayKey(events[0].rawDate), '2026-11-21');
  assert.equal(events[0].date, 'November 21, 2026');
  assert.equal(events[3].location, 'Bayside College');
});

test('distinguishes a valid season with no events from an unexpected response', () => {
  assert.deepEqual(normalizeEventList({ events: [] }), []);
  assert.throws(() => normalizeEventList({ events: null }), /unexpected response/i);
});

test('today compares each multi-day event against its own venue calendar', () => {
  const cal = createEventCalendar(new Date('2026-12-12T01:00:00Z'));
  const venueEvents = normalizeEventList({ events: [
    {code:'TUCSON', dateStart:'2026-12-11T09:00:00-07:00', dateEnd:'2026-12-12T18:00:00-07:00', timezone:'America/Phoenix'},
    {code:'NZ', dateStart:'2026-12-12T09:00:00+13:00', dateEnd:'2026-12-13T15:00:00+13:00', timezone:'Pacific/Auckland'},
    {code:'TOMORROW-AZ', dateStart:'2026-12-12', timezone:'America/Phoenix'},
  ]});
  const results = venueEvents.map(cal);
  assert.deepEqual(results.map(r => r.today), ['2026-12-11','2026-12-12','2026-12-11']);
  assert.deepEqual(results.map(r => r.status), ['ongoing','ongoing','upcoming']);
  assert.deepEqual(results.map(r => matchesEventDateScope(r,'today')), [true,true,false]);
  assert.ok(results.every(r => matchesEventDateScope(r,'weekend')));
});

test('weekend includes Sun–Mon and Fri–Sat intersections, not a second weekend or unknown date', () => {
  const cal = createEventCalendar(new Date('2026-12-13T12:00:00Z'));
  const venueEvents = normalizeEventList({ events: [
    {code:'FIRST', dateStart:'2026-12-13', dateEnd:'2026-12-14', timezone:'Etc/UTC'},
    {code:'SECOND', dateStart:'2026-12-11', dateEnd:'2026-12-12', timezone:'Etc/UTC'},
    {code:'NEXT', dateStart:'2026-12-19', timezone:'Etc/UTC'},
    {code:'BAD-DATE', dateStart:'2026-02-30', timezone:'Etc/UTC'},
  ]});
  assert.deepEqual(venueEvents.map(e => matchesEventDateScope(cal(e),'weekend')), [true,true,false,false]);
});

test('championship and premier calendars remain ongoing through the last venue day', () => {
  const entries = normalizeEventList({ events: [
    {code:'USAZCMP', name:'Arizona Championship', dateStart:'2027-02-26T00:00:00', dateEnd:'2027-02-27T00:00:00', timezone:'America/Phoenix'},
    {code:'PREMIER', name:'Premier event', dateStart:'2027-02-26', dateEnd:'2027-02-27', timezone:'Pacific/Auckland'},
  ]});
  const lateInArizona = createEventCalendar(new Date('2027-02-28T06:59:00Z'));
  assert.deepEqual(entries.map(e => lateInArizona(e).status), ['ongoing','completed']);
  assert.equal(createEventCalendar(new Date('2027-02-28T07:00:00Z'))(entries[0]).status, 'completed');
  assert.equal(createEventCalendar(new Date('2027-02-26T06:59:00Z'))(entries[0]).status, 'upcoming');
});
