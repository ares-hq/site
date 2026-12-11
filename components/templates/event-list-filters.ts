import type { BasicEventInfo } from '@/api/utils/types';

export type EventListEntry = BasicEventInfo & {
  venue?: string;
  city?: string;
  region?: string;
  country?: string;
  dateEnd?: string;
  timezone?: string;
};

const COUNTRY_ALIASES: Record<string, string> = {
  us: 'United States', usa: 'United States', 'united states of america': 'United States',
  uk: 'United Kingdom', gb: 'United Kingdom', gbr: 'United Kingdom',
  ca: 'Canada', can: 'Canada', cn: 'China', chn: 'China', au: 'Australia', aus: 'Australia',
};

function asText(value: unknown): string {
  if (typeof value !== 'string') return '';
  const text = value.trim().replace(/\s+/g, ' ');
  return /^(?:n\/?a|tbd|unknown|[-–—])$/i.test(text) ? '' : text;
}

const eventDateFormat = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function normalizeCountry(value: unknown): string {
  const country = asText(value);
  return Object.hasOwn(COUNTRY_ALIASES, country.toLowerCase())
    ? COUNTRY_ALIASES[country.toLowerCase()]
    : country;
}

export function normalizeEventList(payload: unknown): EventListEntry[] {
  if (payload == null || typeof payload !== 'object' || !('events' in payload) || !Array.isArray(payload.events)) {
    throw new Error('The event list returned an unexpected response.');
  }
  const events: EventListEntry[] = [];
  for (const value of payload.events) {
    if (!value || typeof value !== 'object') continue;
    const raw = value as Record<string, unknown>;
    const eventCode = asText(raw.code);
    if (!eventCode) continue;
    const city = asText(raw.city);
    const region = asText(raw.stateprov) || asText(raw.stateProv);
    const country = normalizeCountry(raw.country);
    const venue = asText(raw.venue);
    const dateStart = asText(raw.dateStart) || asText(raw.dateEnd);
    const location = [city, region, country].filter(Boolean).join(', ');
    events.push({
      name: asText(raw.name) || eventCode,
      eventCode,
      location: location || venue || 'TBD',
      venue,
      city,
      region,
      country,
      date: formatEventDate(dateStart),
      rawDate: dateStart,
      dateEnd: asText(raw.dateEnd),
      timezone: asText(raw.timezone),
      type: asText(raw.type),
    });
  }
  return events;
}

export function dayKey(date: string | undefined): string {
  return date?.match(/^\d{4}-\d{2}-\d{2}(?=$|[T\s])/)?.[0] ?? '';
}

function formatEventDate(date: string): string {
  const day = dayKey(date);
  const parsed = new Date(day || date);
  return Number.isFinite(parsed.getTime())
    ? eventDateFormat.format(parsed)
    : 'TBD';
}

export function normalizeSearch(value: string): string {
  return value.normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function searchableEvent(event: EventListEntry): string {
  const code = normalizeSearch(event.eventCode);
  return [
    event.name, code, code.replace(/ /g, ''), event.location,
    event.venue, event.city, event.region, event.country, event.date, event.rawDate, event.type,
  ].map((part) => normalizeSearch(part || '')).filter(Boolean).join(' ');
}

export function eventLocationKey(value?: string): string {
  return (value || '').trim().toLowerCase();
}

export function eventLocations(events: EventListEntry[], field: 'country' | 'region') {
  const labels = new Map<string, string>();
  for (const event of events) {
    const label = event[field]?.trim();
    if (label) labels.set(eventLocationKey(label), labels.get(eventLocationKey(label)) ?? label);
  }
  return [...labels.entries()].map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export type EventDateScope = 'all' | 'today' | 'weekend';

function dateKeyAt(instant: Date, zone?: string): string {
  if (zone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(instant);
      const part = (type: string) => parts.find((value) => value.type === type)?.value;
      return `${part('year')}-${part('month')}-${part('day')}`;
    } catch {
      // Missing or invalid venue zones use the viewer's local calendar day.
    }
  }
  return `${instant.getFullYear()}-${String(instant.getMonth() + 1).padStart(2, '0')}-${String(instant.getDate()).padStart(2, '0')}`;
}

function verifiedDay(value: string | undefined) {
  const key = dayKey(value);
  if (!key) return '';
  const date = new Date(key + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(key) ? key : '';
}

/** Reuses timezone work across an entire event list; UTC is only used for calendar arithmetic. */
export function createEventCalendar(now: Date) {
  const todayByZone = new Map<string, string>();
  return (event: EventListEntry) => {
    const zone = event.timezone || '';
    let today = todayByZone.get(zone);
    if (!today) {
      today = dateKeyAt(now, zone);
      todayByZone.set(zone, today);
    }
    const start = verifiedDay(event.rawDate);
    const parsedEnd = verifiedDay(event.dateEnd);
    const end = parsedEnd && parsedEnd >= start ? parsedEnd : start;
    const fallback = start ? null : new Date(event.date);
    const statusStart = start || (fallback && Number.isFinite(fallback.getTime()) ? dateKeyAt(fallback) : '');
    const status = (!statusStart || today < statusStart ? 'upcoming'
      : today <= (end || statusStart) ? 'ongoing' : 'completed') as 'upcoming' | 'ongoing' | 'completed';
    return { today, start, end, status };
  };
}

type EventCalendar = ReturnType<ReturnType<typeof createEventCalendar>>;

/** "This weekend" is the next Saturday–Sunday, including the current weekend on Sunday. */
export function matchesEventDateScope({ today, start, end }: EventCalendar, scope: EventDateScope): boolean {
  if (scope === 'all') return true;
  if (!start || !end) return false;
  if (scope === 'today') return start <= today && today <= end;

  const saturday = new Date(today + 'T00:00:00Z');
  const weekday = saturday.getUTCDay();
  saturday.setUTCDate(saturday.getUTCDate() + (weekday === 0 ? -1 : 6 - weekday));
  const weekendStart = saturday.toISOString().slice(0, 10);
  saturday.setUTCDate(saturday.getUTCDate() + 1);
  const weekendEnd = saturday.toISOString().slice(0, 10);
  // Include events spanning any portion of the weekend (including Fri–Sat or Sun–Mon).
  return start <= weekendEnd && end >= weekendStart;
}
