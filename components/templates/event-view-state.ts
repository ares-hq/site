import type { EventDateScope } from './event-list-filters';

type EventStatus = 'upcoming' | 'ongoing' | 'completed';
type ViewState<Year extends number> = {
  selectedYear: Year;
  searchQuery: string;
  page: number;
  eventSort: 'name' | 'status' | 'date';
  eventSortAsc: boolean;
  selectedMonth: string;
  statusFilters: EventStatus[];
  country: string;
  region: string;
  dateScope: EventDateScope;
};

export function restoreEventView<Year extends number>(
  raw: unknown, fallback: ViewState<Year>, years: readonly Year[], months: readonly string[],
): ViewState<Year> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const v = raw as Record<string, unknown>;
  const year = years.find((candidate) => candidate === v.selectedYear);
  const statuses = fallback.statusFilters.filter((status) => Array.isArray(v.statusFilters) && v.statusFilters.includes(status));
  return {
    selectedYear: year ?? fallback.selectedYear,
    searchQuery: typeof v.searchQuery === 'string' ? v.searchQuery.slice(0, 200) : fallback.searchQuery,
    page: typeof v.page === 'number' && Number.isSafeInteger(v.page) && v.page >= 0 && v.page < 500 ? v.page : fallback.page,
    eventSort: v.eventSort === 'name' || v.eventSort === 'status' || v.eventSort === 'date' ? v.eventSort : fallback.eventSort,
    eventSortAsc: typeof v.eventSortAsc === 'boolean' ? v.eventSortAsc : fallback.eventSortAsc,
    selectedMonth: typeof v.selectedMonth === 'string' && months.includes(v.selectedMonth) ? v.selectedMonth : fallback.selectedMonth,
    statusFilters: statuses.length ? statuses : fallback.statusFilters,
    country: typeof v.country === 'string' ? v.country.slice(0, 120) : fallback.country,
    region: typeof v.region === 'string' ? v.region.slice(0, 120) : fallback.region,
    dateScope: (!year || year === fallback.selectedYear) && (v.dateScope === 'today' || v.dateScope === 'weekend') ? v.dateScope : fallback.dateScope,
  };
}
