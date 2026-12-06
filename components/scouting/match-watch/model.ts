export type WatchEvent = {
  code: string;
  name: string;
  locality: string;
  timezone: string | null;
  start: string | null;
  end: string | null;
};

export type WatchResult = {
  id: string;
  label: string;
  postedAt: number;
  posted: string;
  red: { score: number; teams: number[] };
  blue: { score: number; teams: number[] };
};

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

export function validEventCode(value: unknown): string | null {
  return typeof value === 'string' && /^[A-Z0-9_-]{1,32}$/i.test(value) ? value : null;
}

export function eventOptions(response: unknown): WatchEvent[] {
  const events = record(response)?.events;
  if (!Array.isArray(events)) throw new Error('Invalid event list');
  return events.flatMap((value): WatchEvent[] => {
    const item = record(value);
    const code = validEventCode(item?.code);
    if (!item || !code) return [];
    const place = [item.city, item.stateprov, item.country].filter((value): value is string => typeof value === 'string' && !!value.trim());
    return [{
      code,
      name: typeof item.name === 'string' && item.name.trim() ? item.name : code,
      locality: place.join(', '),
      timezone: typeof item.timezone === 'string' ? item.timezone : null,
      start: safeDate(item.dateStart),
      end: safeDate(item.dateEnd) ?? safeDate(item.dateStart),
    }];
  });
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

export function eventWindow(event: WatchEvent, today: string): EventWindow {
  if (event.start === null || event.end === null || event.end < event.start) return 'unknown';
  if (today < event.start) return 'upcoming';
  if (today > event.end) return 'past';
  return 'scheduled now';
}

function points(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function allianceTeams(value: unknown, color: 'red' | 'blue'): number[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.flatMap((team) => {
    const row = record(team);
    const number = positiveInt(row?.teamNumber);
    return number !== null && typeof row?.station === 'string' && row.station.toLowerCase().startsWith(color) ? [number] : [];
  })));
}

export function postedResults(response: unknown): WatchResult[] {
  // The existing client returns [] on failure; distinguish that from a valid empty feed.
  const matches = record(response)?.matches;
  if (!Array.isArray(matches)) throw new Error('Invalid match feed');
  const byId = new Map<string, WatchResult>();
  for (const raw of matches) {
    const match = record(raw);
    if (!match) continue;
    const round = typeof match.tournamentLevel === 'string' ? match.tournamentLevel.toUpperCase() : '';
    if (!['QUALIFICATION', 'PLAYOFF', 'FINAL', 'FINALS', 'SEMIFINAL', 'QUARTERFINAL'].includes(round)) continue;
    const number = positiveInt(match.matchNumber);
    const red = points(match.scoreRedFinal);
    const blue = points(match.scoreBlueFinal);
    const posted = typeof match.postResultTime === 'string' ? match.postResultTime : '';
    const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(posted);
    const postedAt = posted ? Date.parse(hasOffset ? posted : posted + 'Z') : NaN;
    // A pair of numeric scores plus an official posting timestamp is the
    // evidence for a result. A genuine posted 0–0 is therefore valid.
    if (number === null || red === null || blue === null || !Number.isFinite(postedAt)) continue;
    const series = positiveInt(match.series) ?? positiveInt(match.matchSeries);
    const id = `${round}:${series ?? ''}:${number}`;
    const description = typeof match.description === 'string' ? match.description.trim() : '';
    const item: WatchResult = {
      id,
      label: description || (round === 'QUALIFICATION' ? `Qualification ${number}` : `Playoff ${number}`),
      postedAt,
      posted,
      red: { score: red, teams: allianceTeams(match.teams, 'red') },
      blue: { score: blue, teams: allianceTeams(match.teams, 'blue') },
    };
    if ((byId.get(id)?.postedAt ?? -Infinity) <= postedAt) byId.set(id, item);
  }
  return [...byId.values()].sort((a, b) => b.postedAt - a.postedAt || b.id.localeCompare(a.id, undefined, { numeric: true }));
}

export function changedResults(previous: WatchResult[], next: WatchResult[]) {
  const seen = new Map(previous.map((m) => [m.id, `${m.red.score}:${m.blue.score}`]));
  let added = 0;
  let corrected = 0;
  for (const match of next) {
    const scores = seen.get(match.id);
    if (scores === undefined) added += 1;
    else if (scores !== `${match.red.score}:${match.blue.score}`) corrected += 1;
  }
  return { added, corrected };
}

export function pollDelay(failures: number): number | null {
  if (failures >= 3) return null;
  return 45_000 * 2 ** Math.max(0, failures);
}
