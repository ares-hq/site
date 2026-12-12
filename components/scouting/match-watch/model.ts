type WatchEvent = { start: string | null; end: string | null };
export type EventWindow = 'scheduled now' | 'upcoming' | 'past' | 'unknown';

function positiveInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : null;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function safeDate(value: unknown): string | null {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value) && Number.isFinite(Date.parse(value))
    ? value.slice(0, 10) : null;
}

export function localCalendarDay(now = new Date(), timezone?: string | null): string {
  if (timezone) {
    try {
      const parts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
      return ['year', 'month', 'day'].map((part) => parts.find((item) => item.type === part)?.value).join('-');
    } catch { /* Some historical event locations have invalid time zones. */ }
  }
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

export function eventWindow(event: Pick<WatchEvent, 'start' | 'end'>, today: string): EventWindow {
  if (event.start === null || event.end === null || event.end < event.start) return 'unknown';
  if (today < event.start) return 'upcoming';
  if (today > event.end) return 'past';
  return 'scheduled now';
}

export function dashboardEventWindow(schedule: { dateStart: unknown; dateEnd: unknown; timezone: unknown }, now = new Date()): EventWindow {
  const start = safeDate(schedule.dateStart);
  const end = safeDate(schedule.dateEnd) ?? start;
  if (!start || !end || end < start) return 'unknown';
  try {
    if (typeof schedule.timezone === 'string' && schedule.timezone) {
      const date = new Intl.DateTimeFormat('en', { timeZone: schedule.timezone });
      return eventWindow({ start, end }, localCalendarDay(now, date.resolvedOptions().timeZone));
    }
  } catch { /* Without the venue time zone, only label unambiguous dates. */ }
  const delta = 14 * 60 * 60 * 1000;
  if (new Date(now.getTime() - delta).toISOString().slice(0, 10) > end) return 'past';
  if (new Date(now.getTime() + delta).toISOString().slice(0, 10) < start) return 'upcoming';
  return 'unknown';
}

