import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreEventView } from './event-view-state.ts';

const fallback = { selectedYear: 2026, searchQuery: '', page: 0, eventSort: 'date', eventSortAsc: false,
  selectedMonth: 'All', statusFilters: ['upcoming','ongoing','completed'], country: '', region: '', dateScope: 'all' };
const years = [2026,2025], months = ['All','Dec'];

test('restores exact sort, filters, season, and page for an events view', () => {
  const previous = { selectedYear: 2025, searchQuery: 'Waterloo', page: 3, eventSort: 'name', eventSortAsc: true,
    selectedMonth: 'Dec', statusFilters: ['completed'], country: 'canada', region: 'on', dateScope: 'all' };
  assert.deepEqual(restoreEventView(previous, fallback, years, months), previous);
});

test('ignores invalid or corrupted saved navigation preferences', () => {
  const broken = { selectedYear: '2025', page: -1, eventSort: 'missing', eventSortAsc: 'true',
    selectedMonth: 'June', dateScope: 'tomorrow', statusFilters: ['broken'], region: ['on'], country: {} };
  assert.deepEqual(restoreEventView(broken, fallback, years, months), fallback);
  assert.deepEqual(restoreEventView(null, fallback, years, months), fallback);
});

test('keeps valid quick dates for the current season only', () => {
  assert.equal(restoreEventView({ selectedYear: 2026, dateScope: 'weekend' }, fallback, years, months).dateScope, 'weekend');
  assert.equal(restoreEventView({ selectedYear: 2025, dateScope: 'today' }, fallback, years, months).dateScope, 'all');
});
