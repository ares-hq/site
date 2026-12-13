import type { PublishedMatch } from './publishedSchedule';
import type { Stage } from '../teamInfo/event-match-list';

export type MatchForecastRatings = ReadonlyMap<number, { opr: number; endgame: number | null }>;
export type MatchForecast = { red: number; blue: number; startsAt: number };

const localDateTime = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/;
const formatters = new Map<string, Intl.DateTimeFormat>();

/** FIRST sends offset-less venue wall times. Unknown zones and DST overlaps/gaps fail closed. */
function publishedStart(value: string, timezone: string | null) {
  const parts = value.match(localDateTime);
  if (!parts || Number(parts[2]) > 59) return null;
  const wall = `${parts[1]}:${parts[2] ?? '00'}`;
  const utc = Date.parse(wall + 'Z');
  if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 19) !== wall) return null;
  const millis = Number((parts[3] ?? '').padEnd(3, '0'));
  if (parts[4]) {
    const absolute = Date.parse(wall + parts[4]);
    return Number.isFinite(absolute) ? absolute + millis : null;
  }
  if (!timezone) return null;
  try {
    let formatter = formatters.get(timezone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      });
      formatters.set(timezone, formatter);
    }
    const asLocal = (epoch: number) => {
      const values = Object.fromEntries(formatter.formatToParts(epoch).map(({ type, value }) => [type, value]));
      return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}:${values.second}`;
    };
    const candidates = new Set<number>();
    for (const hour of [-24, 0, 24]) {
      const sample = utc + hour * 3_600_000;
      const offset = Date.parse(asLocal(sample) + 'Z') - sample;
      const instant = utc - offset;
      if (Number.isFinite(instant) && asLocal(instant) === wall) candidates.add(instant + millis);
    }
    return candidates.size === 1 ? [...candidates][0] : null;
  } catch {
    return null;
  }
}

/** Sum the four teams' same-season estimates. Ratings omit opponent penalty points. */
export function projectPublishedMatch(match: PublishedMatch, stage: Stage, timezone: string | null, ratings: MatchForecastRatings, now: number): MatchForecast | null {
  if (stage === 'PRACTICE' || match.score || match.timeKind === 'actual' || match.resultPending || !match.time) return null;
  if (match.red.length !== 2 || match.blue.length !== 2 || new Set([...match.red, ...match.blue]).size !== 4) return null;
  const startsAt = publishedStart(match.time, timezone);
  if (startsAt === null || !Number.isFinite(now) || startsAt <= now) return null;
  const predict = (teams: number[]) => {
    let total = 0;
    for (const team of teams) {
      const rating = ratings.get(team);
      if (!rating || rating.endgame === null || !Number.isFinite(rating.opr) || !Number.isFinite(rating.endgame)) return null;
      total += rating.opr + rating.endgame;
    }
    // Negative OPR estimates may be valid fitted coefficients; the displayed score cannot go below zero.
    return Number.isSafeInteger(Math.round(total)) ? Math.max(0, Math.round(total)) : null;
  };
  const red = predict(match.red);
  const blue = predict(match.blue);
  return red === null || blue === null ? null : { red, blue, startsAt };
}
