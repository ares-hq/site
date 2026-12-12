import { dashboardEventWindow, eventWindow, localCalendarDay, type EventWindow, type WatchEvent } from './model';

export type WatchFilter = 'all' | 'today' | 'upcoming' | 'replays';
export type EventChoice = { event: WatchEvent; status: EventWindow; broadcastId?: string };

// Today is a venue-local schedule state, not proof that robots or video are live.
export function watchDirectoryStatus(
  event: WatchEvent,
  now = new Date(),
  localDays = new Map<string, string | null>(),
): EventWindow {
  if (event.timezone && !localDays.has(event.timezone)) {
    let day: string | null = null;
    try {
      const timeZone = new Intl.DateTimeFormat('en', { timeZone: event.timezone }).resolvedOptions().timeZone;
      day = localCalendarDay(now, timeZone);
    } catch { /* Use a conservative date range when the timezone is missing or invalid. */ }
    localDays.set(event.timezone, day);
  }
  const today = event.timezone ? localDays.get(event.timezone) : null;
  if (today) return eventWindow(event, today);
  return dashboardEventWindow({ dateStart: event.start, dateEnd: event.end, timezone: null }, now);
}

const provinces: Readonly<Record<string, string>> = {
  ab: 'alberta', bc: 'british columbia', mb: 'manitoba', nb: 'new brunswick',
  nl: 'newfoundland and labrador', ns: 'nova scotia', nt: 'northwest territories',
  nu: 'nunavut', on: 'ontario', pe: 'prince edward island', qc: 'quebec',
  sk: 'saskatchewan', yt: 'yukon',
};

function normalize(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function locationTerms(value: string) {
  const parts = value.split(',').map(normalize);
  if (!['canada', 'can'].includes(parts.at(-1) ?? '')) return '';
  const area = parts.at(-2) ?? '';
  const province = provinces[area] ?? '';
  const abbreviation = Object.keys(provinces).find((key) => provinces[key] === area) ?? '';
  return `canada ${province} ${abbreviation}`;
}

export function filterWatchEvents(entries: readonly EventChoice[], search: string, filter: WatchFilter) {
  const terms = normalize(search).split(' ').filter(Boolean);
  return entries.filter(({ event, status, broadcastId }) => {
    if (filter === 'today' && status !== 'scheduled now') return false;
    if (filter === 'upcoming' && status !== 'upcoming') return false;
    if (filter === 'replays' && (status !== 'past' || !broadcastId)) return false;
    if (!terms.length) return true;
    const index = normalize(`${event.code} ${event.name} ${event.locality} ${locationTerms(event.locality)}`);
    return terms.every((term) => index.includes(term));
  });
}
