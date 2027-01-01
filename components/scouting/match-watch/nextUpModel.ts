import type { PublishedMatch } from '../publishedSchedule';

type Scope = Record<string, unknown>;
const isObject = (value: unknown): value is Scope =>
  value != null && typeof value === 'object' && !Array.isArray(value);

export type ScheduleTeam = { number: number; name: string };
export type ScheduledMatch = {
  key: string;
  label: string;
  series: number;
  number: number;
  teams: ScheduleTeam[];
  /** Official FIRST v2 hybrid planned time. Never reinterpret it as an estimate. */
  scheduled: string | null;
  started: boolean;
};

const VALID_ZONES = new Map<string, Intl.DateTimeFormat>();
const iso = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.(\d{1,7}))?)?(Z|[+-]\d\d:\d\d)?$/i;
const validText = (input: unknown) => typeof input === 'string' && input.trim() ? input.trim() : null;

function zoneClock(zone: string) {
  if (VALID_ZONES.has(zone)) return VALID_ZONES.get(zone) ?? null;
  try {
    const clock = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
      second: '2-digit', hourCycle: 'h23',
    });
    if (VALID_ZONES.size < 32) VALID_ZONES.set(zone, clock);
    return clock;
  } catch {
    return null;
  }
}

function wallClock(at: number, timeZone: string) {
  const clock = zoneClock(timeZone);
  if (!clock) return NaN;
  const parts = Object.fromEntries(clock.formatToParts(new Date(at)).map(({type, value}) => [type, Number(value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

function parseTime(value: unknown) {
  if (typeof value !== 'string') return null;
  const match = iso.exec(value.trim());
  if (!match) return null;
  const [, y, m, d, h, min, sec = '00', frac = '', offset] = match;
  const [year, month, day, hour, minute, second] = [y,m,d,h,min,sec].map(Number);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  const wall = Date.UTC(year, month - 1, day, hour, minute, second);
  if (new Date(wall).getUTCDate() !== day) return null;
  const offsetInstant = offset ? Date.parse(`${y}-${m}-${d}T${h}:${min}:${sec}.${frac.padEnd(3, '0').slice(0, 3)}${offset}`) : null;
  if (offsetInstant != null && !Number.isFinite(offsetInstant)) return null;
  return { wall, offset, instant: offsetInstant };
}

/** FIRST timestamps without offsets are in the official venue timezone. */
export function scheduleInstant(value: unknown, timezone: string | null): number | null {
  const parsed = parseTime(value);
  if (!parsed) return null;
  if (parsed.instant != null) return parsed.instant;
  if (!timezone) return null;
  const initialWall = wallClock(parsed.wall, timezone);
  if (!Number.isFinite(initialWall)) return null;
  const first = parsed.wall + parsed.wall - initialWall;
  const second = first + parsed.wall - wallClock(first, timezone);
  if (!Number.isFinite(second) || wallClock(second, timezone) !== parsed.wall) return null;
  // Ambiguous DST fall-back wall times are not enough to infer an exact instant.
  if (wallClock(second - 3_600_000, timezone) === parsed.wall || wallClock(second + 3_600_000, timezone) === parsed.wall) return null;
  return second;
}

export function formatScheduleTime(value: string, timezone: string | null) {
  const parsed = parseTime(value);
  if (!parsed) return null;
  const options: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' };
  if (parsed.instant != null && timezone && zoneClock(timezone)) {
    return new Intl.DateTimeFormat('en', { ...options, timeZone: timezone, timeZoneName: 'short' }).format(new Date(parsed.instant));
  }
  const time = new Intl.DateTimeFormat('en', { ...options, timeZone: 'UTC' }).format(new Date(parsed.wall));
  return `${time} · ${parsed.offset ? (parsed.offset.toUpperCase() === 'Z' ? 'UTC' : 'UTC' + parsed.offset) : 'event local time'}`;
}

export function asTeamNumber(input: unknown) {
  const raw = typeof input === 'number' ? String(input) : typeof input === 'string' ? input.trim() : '';
  return /^[1-9]\d{0,7}$/.test(raw) ? Number(raw) : null;
}

function normalizeTeams(value: unknown): ScheduleTeam[] {
  if (!Array.isArray(value)) return [];
  const teams = new Map<number, ScheduleTeam>();
  for (const entry of value) {
    if (!isObject(entry)) continue;
    const number = asTeamNumber(entry.teamNumber);
    if (!number) continue;
    const name = validText(entry.teamName) ?? '';
    if (!teams.has(number) || name) teams.set(number, { number, name });
  }
  return [...teams.values()];
}

const played = (row: Scope) => Boolean(
  (parseTime(row.actualStartTime)?.wall ?? 0) > 0 || (parseTime(row.postResultTime)?.wall ?? 0) > 0);

/** Event dashboard derives Next match from exactly the same rows as the match list. */
export function nextMatchRows(rows: PublishedMatch[] | null): ScheduledMatch[] | null {
  return rows?.map(row => ({
    key: row.key, label: row.key.startsWith('QUALIFICATION:') ? `Qualification ${row.number}` : row.label, series: row.series, number: row.number,
    teams: [...new Set([...row.red, ...row.blue])].map(number => ({ number, name: row.teamNames?.[number] ?? '' })),
    scheduled: parseTime(row.time) ? row.time : null,
    started: !!row.started || !!row.score || row.timeKind === 'actual',
  })) ?? null;
}

/** Known mirror shape is the documented FIRST v2 hybrid response; null is a failed/unusable feed. */
export function inspectSchedule(raw: unknown, scope: 'qual' | 'playoff'): ScheduledMatch[] | null {
  if (!isObject(raw) || !Array.isArray(raw.schedule)) return null;
  const found = new Map<string, ScheduledMatch>();
  for (const item of raw.schedule) {
    if (!isObject(item)) continue;
    const stage = validText(item.tournamentLevel)?.toUpperCase();
    if (scope === 'qual' ? stage !== 'QUALIFICATION' : !stage || !['PLAYOFF', 'SEMIFINAL', 'QUARTERFINAL', 'FINAL', 'FINALS'].includes(stage)) continue;
    if (typeof item.matchNumber !== 'number' || !Number.isSafeInteger(item.matchNumber) || item.matchNumber < 1) continue;
    const series = typeof item.series === 'number' && Number.isSafeInteger(item.series) && item.series >= 0 ? item.series : 0;
    const key = `${stage}:${series}:${item.matchNumber}`;
    const teams = normalizeTeams(item.teams);
    const scheduled = parseTime(item.startTime) ? item.startTime as string : null;
    const description = validText(item.description);
    const label = description || (scope === 'qual' ? `Qualification ${item.matchNumber}` :
      series ? `Playoff ${series}, match ${item.matchNumber}` : `Playoff match ${item.matchNumber}`);
    const old = found.get(key);
    const started = played(item);
    if (!old || started || (!old.started && teams.length > old.teams.length)) {
      found.set(key, { key, label, series, number: item.matchNumber, teams, scheduled, started });
    }
  }
  return raw.schedule.length > 0 && !found.size ? null : [...found.values()];
}

export function scheduleTeams(matches: readonly ScheduledMatch[]): ScheduleTeam[] {
  const teams = new Map<number, ScheduleTeam>();
  for (const match of matches) for (const team of match.teams) {
    if (!teams.has(team.number) || team.name) teams.set(team.number, team);
  }
  return [...teams.values()].sort((a, b) => a.number - b.number);
}

const stageOrder = new Map([['QUALIFICATION', 0], ['QUARTERFINAL', 1], ['PLAYOFF', 1], ['SEMIFINAL', 2], ['FINAL', 3], ['FINALS', 3]]);
const roundSort = (a: ScheduledMatch, b: ScheduledMatch) =>
  (stageOrder.get(a.key.split(':')[0]) ?? 4) - (stageOrder.get(b.key.split(':')[0]) ?? 4) ||
  a.series - b.series || a.number - b.number || a.key.localeCompare(b.key);

export type NextUpResult =
  | { kind: 'complete' | 'unknown-team'; assignedCount: number }
  | { kind: 'scheduled' | 'time-unverified' | 'scheduled-time-passed'; assignedCount: number; match: ScheduledMatch };

export function nextUp(matches: readonly ScheduledMatch[], team: number, timezone: string | null, now = Date.now()): NextUpResult {
  const assigned = matches.filter((m) => m.teams.some((participant) => participant.number === team));
  const unstarted = assigned.filter((m) => !m.started);
  const assignedCount = assigned.length;
  if (!unstarted.length) return { kind: assignedCount ? 'complete' : 'unknown-team', assignedCount } as const;

  const ranked = unstarted.map((match) => ({ match, instant: scheduleInstant(match.scheduled, timezone) }));
  const upcoming = ranked.filter((item) => item.instant != null && item.instant >= now)
    .sort((a, b) => a.instant! - b.instant! || roundSort(a.match,b.match))[0];
  if (upcoming) return { kind: 'scheduled', match: upcoming.match, assignedCount } as const;
  const unknown = ranked.filter((item) => item.instant == null).sort((a, b) => roundSort(a.match,b.match))[0];
  if (unknown) return { kind: 'time-unverified', match: unknown.match, assignedCount } as const;
  const past = ranked.sort((a, b) => a.instant! - b.instant! || roundSort(a.match,b.match))[0];
  return { kind: 'scheduled-time-passed', match: past.match, assignedCount } as const;
}

/** Compare official times for the same match; changing to a different
 * upcoming match or receiving an unverified clock is not a correction. */
export function scheduleChange(previous: ScheduledMatch, next: ScheduledMatch, timezone: string | null) {
  if (previous.key !== next.key || !previous.scheduled || !next.scheduled) return null;
  const oldTime = scheduleInstant(previous.scheduled, timezone);
  const newTime = scheduleInstant(next.scheduled, timezone);
  if (oldTime === null || newTime === null || oldTime === newTime) return null;
  return { from: formatScheduleTime(previous.scheduled, timezone), to: formatScheduleTime(next.scheduled, timezone) };
}
