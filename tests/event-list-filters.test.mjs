import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dayKey,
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
